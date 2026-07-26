package com.tradevault.service;

import com.tradevault.entity.*;
import com.tradevault.entity.enums.LetterOfCreditStatus;
import com.tradevault.entity.enums.LCAmendmentStatus;
import com.tradevault.entity.enums.LCDrawingStatus;
import com.tradevault.entity.enums.CreditFacilityStatus;
import com.tradevault.entity.enums.SanctionsScreeningStatus;
import com.tradevault.exception.BadRequestException;
import com.tradevault.exception.ComplianceHoldException;
import com.tradevault.exception.InvalidStatusTransitionException;
import com.tradevault.exception.ResourceNotFoundException;
import com.tradevault.exception.UnauthorizedAccessException;
import com.tradevault.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;

@Service
public class LetterOfCreditServiceImpl implements LetterOfCreditService {

    private static final Logger logger = LoggerFactory.getLogger(LetterOfCreditServiceImpl.class);

    private final LetterOfCreditRepository lcRepository;
    private final CreditFacilityRepository facilityRepository;
    private final CorporateClientRepository clientRepository;
    private final LCAmendmentRepository amendmentRepository;
    private final LCDrawingRepository drawingRepository;
    private final AuditLogService auditLogService;
    private final SanctionsScreeningService sanctionsScreeningService;
    private final SanctionsScreeningRepository sanctionsScreeningRepository;
    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public LetterOfCreditServiceImpl(
            LetterOfCreditRepository lcRepository,
            CreditFacilityRepository facilityRepository,
            CorporateClientRepository clientRepository,
            LCAmendmentRepository amendmentRepository,
            LCDrawingRepository drawingRepository,
            AuditLogService auditLogService,
            SanctionsScreeningService sanctionsScreeningService,
            SanctionsScreeningRepository sanctionsScreeningRepository,
            NotificationRepository notificationRepository,
            UserRepository userRepository) {
        this.lcRepository = lcRepository;
        this.facilityRepository = facilityRepository;
        this.clientRepository = clientRepository;
        this.amendmentRepository = amendmentRepository;
        this.drawingRepository = drawingRepository;
        this.auditLogService = auditLogService;
        this.sanctionsScreeningService = sanctionsScreeningService;
        this.sanctionsScreeningRepository = sanctionsScreeningRepository;
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
    }

    /**
     * Activation (transition to ACTIVE) of a trade instrument is restricted to ADMIN and Trade
     * Operations (OPERATIONS). Relationship Managers may approve but must not activate.
     */
    private void requireActivationRole(String username) {
        String role = userRepository.findByUsername(username).map(User::getRole).orElse(null);
        if (!"ADMIN".equals(role) && !"OPERATIONS".equals(role)) {
            logger.warn("Activation blocked: user='{}' with role='{}' may not activate this instrument", username, role);
            throw new UnauthorizedAccessException(
                    "Only Admin or Trade Operations can activate. Relationship Managers can approve but not activate.");
        }
    }

    // ─── Read Operations ─────────────────────────────────────────────────────

    public List<LetterOfCredit> getAllLCs() {
        logger.debug("Fetching all Letters of Credit ordered by creation date");
        List<LetterOfCredit> lcs = lcRepository.findAllByOrderByCreatedAtDesc();
        logger.info("Retrieved {} Letters of Credit", lcs.size());
        return lcs;
    }

    public List<LetterOfCredit> getLCsByClientId(Long clientId) {
        logger.debug("Fetching Letters of Credit for clientId={}", clientId);
        List<LetterOfCredit> lcs = lcRepository.findByClientId(clientId);
        logger.info("Retrieved {} Letters of Credit for clientId={}", lcs.size(), clientId);
        return lcs;
    }

    public List<LetterOfCredit> getLCsByRelationshipManagerId(Long rmId) {
        logger.debug("Fetching Letters of Credit for relationshipManagerId={}", rmId);
        List<LetterOfCredit> lcs = lcRepository.findByClientRelationshipManagerId(rmId);
        logger.info("Retrieved {} Letters of Credit for relationshipManagerId={}", lcs.size(), rmId);
        return lcs;
    }

    public LetterOfCredit getLCById(Long id) {
        logger.debug("Fetching Letter of Credit with id={}", id);
        return lcRepository.findById(id)
                .orElseThrow(() -> {
                    logger.warn("Letter of Credit not found with id={}", id);
                    return new ResourceNotFoundException("Letter of Credit not found with id: " + id);
                });
    }

    // ─── Create LC ───────────────────────────────────────────────────────────

    @Transactional
    public LetterOfCredit createLC(LetterOfCredit lc, Long clientId, Long facilityId, String username) {
        logger.info("LC creation initiated by user='{}' for clientId={}, facilityId={}", username, clientId,
                facilityId);

        // LC-001 input validations
        if (lc.getAmount() == null || lc.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            logger.warn("LC creation rejected: invalid amount={}", lc.getAmount());
            throw new BadRequestException("Letter of Credit amount must be greater than zero");
        }
        if (lc.getApplicantName() == null || lc.getApplicantName().trim().isEmpty()) {
            logger.warn("LC creation rejected: missing applicant name");
            throw new BadRequestException("Applicant name is required");
        }
        if (lc.getBeneficiaryName() == null || lc.getBeneficiaryName().trim().isEmpty()) {
            logger.warn("LC creation rejected: missing beneficiary name");
            throw new BadRequestException("Beneficiary name is required");
        }
        LocalDate issueDate = LocalDate.now();
        if (lc.getExpiryDate() == null || !lc.getExpiryDate().isAfter(issueDate)) {
            logger.warn("LC creation rejected: expiryDate={} must be after issueDate={}", lc.getExpiryDate(), issueDate);
            throw new BadRequestException("Expiry date must be after the issue date");
        }

        CorporateClient client = clientRepository.findById(clientId)
                .orElseThrow(() -> {
                    logger.error("Corporate Client not found: clientId={}", clientId);
                    return new ResourceNotFoundException("Corporate Client not found");
                });

        CreditFacility facility = facilityRepository.findById(facilityId)
                .orElseThrow(() -> {
                    logger.error("Credit Facility not found: facilityId={}", facilityId);
                    return new ResourceNotFoundException("Credit Facility not found");
                });

        if (!facility.getClient().getId().equals(client.getId())) {
            logger.warn("Facility-client mismatch: facilityId={} does not belong to clientId={}", facilityId, clientId);
            throw new BadRequestException("Credit facility does not belong to the selected client");
        }

        if (facility.getStatus() != CreditFacilityStatus.ACTIVE) {
            logger.warn("LC creation rejected: facilityId={} is not ACTIVE (status={})", facilityId, facility.getStatus());
            throw new BadRequestException("Credit facility is not ACTIVE and cannot back a new Letter of Credit");
        }

        // Limit Check
        BigDecimal availableLimit = facility.getLimitAmount().subtract(facility.getUtilizedAmount());
        logger.debug("Facility limit check: requested={}, available={}, facilityId={}", lc.getAmount(), availableLimit,
                facilityId);
        if (lc.getAmount().compareTo(availableLimit) > 0) {
            logger.warn("Insufficient credit facility limit for LC. Requested={}, Available={}, facilityId={}",
                    lc.getAmount(), availableLimit, facilityId);
            throw new BadRequestException("Insufficient credit facility limit. Available: " + availableLimit + " USD");
        }

        lc.setClient(client);
        lc.setCreditFacility(facility);
        lc.setIssueDate(issueDate);
        lc.setStatus(LetterOfCreditStatus.DRAFT);
        if (lc.getDrawnAmount() == null) {
            lc.setDrawnAmount(BigDecimal.ZERO);
        }

        if (lc.getLcNumber() == null || lc.getLcNumber().trim().isEmpty()) {
            lc.setLcNumber("LC-" + LocalDate.now().getYear() + "-"
                    + String.format("%04d", (int) (Math.random() * 9000 + 1000)));
        }

        LetterOfCredit savedLC = lcRepository.save(lc);
        logger.info("Letter of Credit created: lcNumber='{}', amount={} {}, clientId={}, by user='{}'",
                savedLC.getLcNumber(), savedLC.getAmount(), savedLC.getCurrency(), clientId, username);

        auditLogService.log(null, username, "LC_CREATION_DRAFT",
                "Created LC Draft: " + savedLC.getLcNumber() + " for " + savedLC.getAmount() + " "
                        + savedLC.getCurrency(),
                null);

        // Sanctions screening trigger
        logger.info("Triggering sanctions screening for LC applicant='{}' and beneficiary='{}'",
                lc.getApplicantName(), lc.getBeneficiaryName());
        sanctionsScreeningService.screenEntity(lc.getApplicantName(), "APPLICANT", "LC", savedLC.getLcNumber());
        sanctionsScreeningService.screenEntity(lc.getBeneficiaryName(), "BENEFICIARY", "LC", savedLC.getLcNumber());

        return savedLC;
    }

    // ─── Status Update ────────────────────────────────────────────────────────

    @Transactional
    public LetterOfCredit updateStatus(Long id, LetterOfCreditStatus status, String username) {
        logger.info("LC status update requested by user='{}': lcId={}, targetStatus='{}'", username, id, status);
        LetterOfCredit lc = getLCById(id);
        LetterOfCreditStatus oldStatus = lc.getStatus();

        // Activation is restricted to ADMIN / Trade Operations (RM may approve but not activate).
        if (status == LetterOfCreditStatus.ACTIVE && oldStatus != LetterOfCreditStatus.ACTIVE) {
            requireActivationRole(username);
        }

        // COMPLIANCE HOLD check
        boolean hasComplianceHold = !sanctionsScreeningRepository
                .findByTransactionIdAndStatus(lc.getLcNumber(), SanctionsScreeningStatus.FLAGGED).isEmpty();
        if (hasComplianceHold) {
            logger.warn(
                    "COMPLIANCE HOLD: Status update blocked for LC='{}', user='{}'. Unresolved FLAGGED screening exists.",
                    lc.getLcNumber(), username);
            auditLogService.log(null, username, "COMPLIANCE_HOLD_BLOCKED",
                    "Blocked status update on LC " + lc.getLcNumber()
                            + " — open compliance hold (FLAGGED screening). Resolve via Compliance module first.",
                    null);
            throw new ComplianceHoldException(
                    "COMPLIANCE_HOLD: Letter of Credit '" + lc.getLcNumber()
                            + "' has an unresolved sanctions screening flag. " +
                            "A Compliance Manager must clear or block this entity before status can be advanced.");
        }

        // LC-002 state machine enforcement
        validateStatusTransition(lc, oldStatus, status);

        lc.setStatus(status);

        // Facility utilization on ACTIVE transition
        if (status == LetterOfCreditStatus.ACTIVE && oldStatus != LetterOfCreditStatus.ACTIVE
                && oldStatus != LetterOfCreditStatus.AMENDED) {
            logger.info("LC transitioning to ACTIVE — blocking facility limit. lcNumber='{}', amount={}",
                    lc.getLcNumber(), lc.getAmount());
            CreditFacility facility = lc.getCreditFacility();
            BigDecimal available = facility.getLimitAmount().subtract(facility.getUtilizedAmount());
            if (lc.getAmount().compareTo(available) > 0) {
                logger.warn("Facility limit exceeded during LC activation. lcNumber='{}', required={}, available={}",
                        lc.getLcNumber(), lc.getAmount(), available);
                throw new BadRequestException("Cannot activate LC: Facility limit exceeded. Available: " + available);
            }
            facility.setUtilizedAmount(facility.getUtilizedAmount().add(lc.getAmount()));
            facilityRepository.save(facility);
            logger.info("Facility limit updated: facilityId={}, newUtilized={}", facility.getId(),
                    facility.getUtilizedAmount());

            notificationRepository.save(new Notification(
                    lc.getClient().getId(),
                    "Letter of Credit Active",
                    "Your Letter of Credit " + lc.getLcNumber() + " is now ACTIVE.",
                    "INFO"));
            logger.debug("Activation notification sent to clientId={} for LC='{}'", lc.getClient().getId(),
                    lc.getLcNumber());
        }

        // Notify the client when the LC is APPROVED (previously only ACTIVE triggered a notification).
        if (status == LetterOfCreditStatus.APPROVED && oldStatus != LetterOfCreditStatus.APPROVED) {
            notificationRepository.save(new Notification(
                    lc.getClient().getId(),
                    "Letter of Credit Approved",
                    "Your Letter of Credit " + lc.getLcNumber() + " has been APPROVED and is awaiting activation.",
                    "INFO"));
            logger.debug("Approval notification sent to clientId={} for LC='{}'", lc.getClient().getId(),
                    lc.getLcNumber());
        }

        LetterOfCredit updated = lcRepository.save(lc);
        logger.info("LC status updated: lcNumber='{}', from='{}' to='{}', by user='{}'",
                lc.getLcNumber(), oldStatus, status, username);
        auditLogService.log(null, username, "LC_STATUS_UPDATE",
                "Updated LC status: " + lc.getLcNumber() + " from " + oldStatus + " to " + status, null);

        return updated;
    }

    /**
     * Enforces the Letter of Credit lifecycle state machine (LC-002).
     * Allowed transitions:
     * DRAFT -> IN_REVIEW; IN_REVIEW -> APPROVED|REJECTED; APPROVED -> ACTIVE;
     * ACTIVE -> DRAWN|EXPIRED; ACTIVE -> AMENDED (only if amendments exist).
     */
    private void validateStatusTransition(LetterOfCredit lc, LetterOfCreditStatus from, LetterOfCreditStatus to) {
        boolean allowed;
        switch (from) {
            case DRAFT:
                allowed = to == LetterOfCreditStatus.IN_REVIEW;
                break;
            case IN_REVIEW:
                allowed = to == LetterOfCreditStatus.APPROVED || to == LetterOfCreditStatus.REJECTED;
                break;
            case APPROVED:
                allowed = to == LetterOfCreditStatus.ACTIVE;
                break;
            case ACTIVE:
                if (to == LetterOfCreditStatus.DRAWN || to == LetterOfCreditStatus.EXPIRED) {
                    allowed = true;
                } else if (to == LetterOfCreditStatus.AMENDED) {
                    allowed = !amendmentRepository.findByLcIdOrderByAmendmentNumberDesc(lc.getId()).isEmpty();
                } else {
                    allowed = false;
                }
                break;
            default:
                allowed = false;
        }
        if (!allowed) {
            logger.warn("Invalid LC status transition attempted: lcNumber='{}', from='{}' to='{}'",
                    lc.getLcNumber(), from, to);
            throw new InvalidStatusTransitionException(
                    "Invalid Letter of Credit status transition: " + from + " -> " + to);
        }
    }

    // ─── Amendment Logic ─────────────────────────────────────────────────────

    @Transactional
    public LCAmendment requestAmendment(Long lcId, BigDecimal newAmount, LocalDate newExpiryDate, String justification,
            String username) {
        logger.info("LC amendment requested by user='{}': lcId={}, newAmount={}, newExpiry={}", username, lcId,
                newAmount, newExpiryDate);
        LetterOfCredit lc = getLCById(lcId);

        // LC-003 preconditions
        if (lc.getStatus() != LetterOfCreditStatus.APPROVED && lc.getStatus() != LetterOfCreditStatus.ACTIVE) {
            logger.warn("Amendment rejected: LC='{}' is in status '{}' (must be APPROVED or ACTIVE)",
                    lc.getLcNumber(), lc.getStatus());
            throw new BadRequestException(
                    "Amendments can only be requested for APPROVED or ACTIVE Letters of Credit");
        }
        boolean hasPending = amendmentRepository.findByLcIdOrderByAmendmentNumberDesc(lcId).stream()
                .anyMatch(a -> a.getStatus() == LCAmendmentStatus.PENDING_APPROVAL);
        if (hasPending) {
            logger.warn("Amendment rejected: LC='{}' already has a PENDING_APPROVAL amendment", lc.getLcNumber());
            throw new BadRequestException(
                    "A pending amendment already exists for this Letter of Credit; resolve it before requesting another");
        }

        LCAmendment amendment = new LCAmendment();
        amendment.setLc(lc);
        amendment.setPreviousAmount(lc.getAmount());
        amendment.setNewAmount(newAmount);
        amendment.setPreviousExpiryDate(lc.getExpiryDate());
        amendment.setNewExpiryDate(newExpiryDate);
        amendment.setJustification(justification);
        amendment.setCreatedBy(username);
        amendment.setStatus(LCAmendmentStatus.PENDING_APPROVAL);

        List<LCAmendment> amendments = amendmentRepository.findByLcIdOrderByAmendmentNumberDesc(lcId);
        int num = amendments.isEmpty() ? 1 : amendments.get(0).getAmendmentNumber() + 1;
        amendment.setAmendmentNumber(num);

        LCAmendment saved = amendmentRepository.save(amendment);
        logger.info("LC amendment created: amendmentNumber={}, lcNumber='{}', previousAmount={}, newAmount={}",
                num, lc.getLcNumber(), lc.getAmount(), newAmount);
        return saved;
    }

    @Transactional
    public LCAmendment processAmendment(Long amendmentId, String status, String username) {
        logger.info("Processing LC amendment amendmentId={} with status='{}' by user='{}'", amendmentId, status,
                username);
        LCAmendment amendment = amendmentRepository.findById(amendmentId)
                .orElseThrow(() -> {
                    logger.warn("Amendment not found: amendmentId={}", amendmentId);
                    return new ResourceNotFoundException("Amendment not found");
                });

        LCAmendmentStatus statusEnum = LCAmendmentStatus.valueOf(status.toUpperCase());
        amendment.setStatus(statusEnum);
        LCAmendment saved = amendmentRepository.save(amendment);

        if (statusEnum == LCAmendmentStatus.APPROVED) {
            LetterOfCredit lc = amendment.getLc();
            BigDecimal diff = amendment.getNewAmount().subtract(amendment.getPreviousAmount());
            logger.debug("Amendment approved: amount difference={}, lcNumber='{}'", diff, lc.getLcNumber());

            if (diff.compareTo(BigDecimal.ZERO) > 0) {
                CreditFacility facility = lc.getCreditFacility();
                BigDecimal available = facility.getLimitAmount().subtract(facility.getUtilizedAmount());
                if (diff.compareTo(available) > 0) {
                    logger.warn(
                            "Insufficient facility limit for amendment increase. required={}, available={}, facilityId={}",
                            diff, available, facility.getId());
                    throw new BadRequestException(
                            "Cannot approve amendment: Insufficient facility limit for the increase of " + diff
                                    + " USD");
                }
                facility.setUtilizedAmount(facility.getUtilizedAmount().add(diff));
                facilityRepository.save(facility);
                logger.info("Facility utilized amount increased by {} for amendment approval. facilityId={}", diff,
                        facility.getId());
            } else if (diff.compareTo(BigDecimal.ZERO) < 0) {
                CreditFacility facility = lc.getCreditFacility();
                facility.setUtilizedAmount(facility.getUtilizedAmount().add(diff)); // diff is negative
                facilityRepository.save(facility);
                logger.info("Facility utilized amount decreased by {} for amendment approval. facilityId={}",
                        diff.abs(), facility.getId());
            }

            lc.setAmount(amendment.getNewAmount());
            lc.setExpiryDate(amendment.getNewExpiryDate());
            lc.setStatus(LetterOfCreditStatus.AMENDED);
            lcRepository.save(lc);
            logger.info("LC amended successfully: lcNumber='{}', newAmount={}, newExpiry={}", lc.getLcNumber(),
                    lc.getAmount(), lc.getExpiryDate());

            auditLogService.log(null, username, "LC_AMENDMENT_APPROVED",
                    "Approved Amendment #" + amendment.getAmendmentNumber() + " for LC: " + lc.getLcNumber()
                            + ". New Amount: " + lc.getAmount(),
                    null);
        } else {
            logger.info("LC amendment rejected: amendmentId={}, lcNumber='{}'", amendmentId,
                    amendment.getLc().getLcNumber());
            auditLogService.log(null, username, "LC_AMENDMENT_REJECTED",
                    "Rejected Amendment #" + amendment.getAmendmentNumber() + " for LC: "
                            + amendment.getLc().getLcNumber(),
                    null);
        }

        return saved;
    }

    // ─── Drawing Logic ────────────────────────────────────────────────────────

    @Transactional
    public LCDrawing presentDrawing(Long lcId, BigDecimal amount, String documents, String username) {
        logger.info("LC drawing presentation initiated by user='{}': lcId={}, amount={}", username, lcId, amount);
        LetterOfCredit lc = getLCById(lcId);

        // LC-004 drawing preconditions: drawings may be presented against an ACTIVE or AMENDED LC.
        // An amendment (e.g. amount/expiry change) leaves the LC operationally live, so drawings must
        // still be permitted once its status becomes AMENDED.
        if (lc.getStatus() != LetterOfCreditStatus.ACTIVE && lc.getStatus() != LetterOfCreditStatus.AMENDED) {
            logger.warn("Drawing rejected: LC='{}' is in status '{}' (must be ACTIVE or AMENDED)", lc.getLcNumber(),
                    lc.getStatus());
            throw new BadRequestException("Drawings can only be presented against an ACTIVE or AMENDED Letter of Credit");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            logger.warn("Drawing rejected: invalid amount={} for LC='{}'", amount, lc.getLcNumber());
            throw new BadRequestException("Drawing amount must be greater than zero");
        }
        BigDecimal drawn = lc.getDrawnAmount() == null ? BigDecimal.ZERO : lc.getDrawnAmount();
        BigDecimal availableBalance = lc.getAmount().subtract(drawn);
        if (amount.compareTo(availableBalance) > 0) {
            logger.warn("Drawing rejected: amount={} exceeds available LC balance={} for LC='{}'", amount,
                    availableBalance, lc.getLcNumber());
            throw new BadRequestException(
                    "Drawing amount exceeds the available Letter of Credit balance. Available: " + availableBalance);
        }

        LCDrawing drawing = new LCDrawing();
        drawing.setLc(lc);
        drawing.setDrawingRef("DRW-" + lc.getLcNumber() + "-" + System.currentTimeMillis() % 10000);
        drawing.setAmount(amount);
        drawing.setPresentationDate(LocalDate.now());
        drawing.setDocumentsPresented(documents);
        drawing.setStatus(LCDrawingStatus.PENDING_REVIEW);

        // Documentary compliance check
        boolean hasBillOfLading = documents.toUpperCase().contains("BILL OF LADING");
        boolean hasInvoice = documents.toUpperCase().contains("INVOICE");
        if (!hasBillOfLading || !hasInvoice) {
            drawing.setStatus(LCDrawingStatus.DISCREPANT);
            drawing.setDiscrepancyNotes(
                    "Missing required document: Bill of Lading or Commercial Invoice in the presentation.");
            logger.warn("Drawing discrepancy detected for LC='{}': hasBillOfLading={}, hasInvoice={}",
                    lc.getLcNumber(), hasBillOfLading, hasInvoice);
        } else {
            logger.debug("Drawing documentary check passed for LC='{}'", lc.getLcNumber());
        }

        LCDrawing saved = drawingRepository.save(drawing);
        logger.info("LC drawing submitted: drawingRef='{}', status='{}', lcNumber='{}'",
                saved.getDrawingRef(), saved.getStatus(), lc.getLcNumber());
        return saved;
    }

    @Transactional
    public LCDrawing processDrawing(Long drawingId, String status, String discrepancyNotes, String username) {
        logger.info("Processing LC drawing drawingId={} with status='{}' by user='{}'", drawingId, status, username);
        LCDrawing drawing = drawingRepository.findById(drawingId)
                .orElseThrow(() -> {
                    logger.warn("Drawing not found: drawingId={}", drawingId);
                    return new ResourceNotFoundException("Drawing not found");
                });

        LCDrawingStatus statusEnum = LCDrawingStatus.valueOf(status.toUpperCase());
        drawing.setStatus(statusEnum);
        if (discrepancyNotes != null) {
            drawing.setDiscrepancyNotes(discrepancyNotes);
        }

        if (statusEnum == LCDrawingStatus.PAID) {
            LetterOfCredit lc = drawing.getLc();
            CreditFacility facility = lc.getCreditFacility();

            BigDecimal releaseAmount = drawing.getAmount().min(facility.getUtilizedAmount());
            facility.setUtilizedAmount(facility.getUtilizedAmount().subtract(releaseAmount));
            facilityRepository.save(facility);
            logger.info("Facility limit released after LC drawing payment: drawingRef='{}', released={}, facilityId={}",
                    drawing.getDrawingRef(), releaseAmount, facility.getId());

            // LC-004 balance tracking: accumulate drawn amount
            BigDecimal drawn = lc.getDrawnAmount() == null ? BigDecimal.ZERO : lc.getDrawnAmount();
            drawn = drawn.add(drawing.getAmount());
            lc.setDrawnAmount(drawn);

            // Only mark DRAWN when the LC is fully utilized; otherwise it stays ACTIVE
            if (drawn.compareTo(lc.getAmount()) >= 0) {
                lc.setStatus(LetterOfCreditStatus.DRAWN);
                logger.info("LC fully utilized and marked DRAWN: lcNumber='{}', drawnAmount={}, amount={}",
                        lc.getLcNumber(), drawn, lc.getAmount());
            } else {
                logger.info("LC partially drawn, remains ACTIVE: lcNumber='{}', drawnAmount={}, amount={}",
                        lc.getLcNumber(), drawn, lc.getAmount());
            }
            lcRepository.save(lc);

            auditLogService.log(null, username, "LC_DRAWING_PAID",
                    "Paid drawing " + drawing.getDrawingRef() + " of " + drawing.getAmount() + " USD. Released limit.",
                    null);
        }

        LCDrawing result = drawingRepository.save(drawing);
        logger.info("LC drawing processed: drawingRef='{}', finalStatus='{}'", drawing.getDrawingRef(), status);
        return result;
    }

    // ─── Closure & Expiry (LC-005) ──────────────────────────────────────────────

    @Transactional
    public LetterOfCredit closeLc(Long id, Principal principal) {
        String username = principal.getName();
        logger.info("LC closure requested by user='{}': lcId={}", username, id);
        LetterOfCredit lc = getLCById(id);

        // No outstanding obligations: reject if any drawing is still mid-flight
        boolean midDrawing = drawingRepository.findByLcIdOrderByPresentationDateDesc(id).stream()
                .anyMatch(d -> d.getStatus() == LCDrawingStatus.PENDING_REVIEW
                        || d.getStatus() == LCDrawingStatus.DISCREPANT
                        || d.getStatus() == LCDrawingStatus.APPROVED);
        if (midDrawing) {
            logger.warn("LC closure rejected: LC='{}' has outstanding drawings under review/approval", lc.getLcNumber());
            throw new BadRequestException(
                    "Letter of Credit has outstanding drawing obligations and cannot be closed");
        }
        if (lc.getStatus() == LetterOfCreditStatus.CLOSED) {
            logger.warn("LC closure rejected: LC='{}' is already CLOSED", lc.getLcNumber());
            throw new BadRequestException("Letter of Credit is already closed");
        }

        releaseRemainingFacilityLimit(lc);

        lc.setStatus(LetterOfCreditStatus.CLOSED);
        LetterOfCredit saved = lcRepository.save(lc);
        logger.info("LC closed: lcNumber='{}', by user='{}'", lc.getLcNumber(), username);

        notificationRepository.save(new Notification(
                lc.getClient().getId(),
                "Letter of Credit Closed",
                "Your Letter of Credit " + lc.getLcNumber() + " has been CLOSED.",
                "INFO"));

        auditLogService.log(null, username, "LC_CLOSED",
                "Closed LC " + lc.getLcNumber() + ". Released remaining facility limit.", null);

        return saved;
    }

    @Transactional
    public int expireLcsPastExpiry() {
        LocalDate today = LocalDate.now();
        // expiryDate <= today  ==  expiryDate before (today + 1 day)
        List<LetterOfCredit> expiring = lcRepository.findByStatusAndExpiryDateBefore(
                LetterOfCreditStatus.ACTIVE, today.plusDays(1));
        logger.info("Auto-expiry sweep: found {} ACTIVE LCs past expiry (as of {})", expiring.size(), today);

        int count = 0;
        for (LetterOfCredit lc : expiring) {
            releaseRemainingFacilityLimit(lc);
            lc.setStatus(LetterOfCreditStatus.EXPIRED);
            lcRepository.save(lc);

            notificationRepository.save(new Notification(
                    lc.getClient().getId(),
                    "Letter of Credit Expired",
                    "Your Letter of Credit " + lc.getLcNumber() + " has EXPIRED as of " + today + ".",
                    "WARNING"));

            auditLogService.log(null, "SYSTEM", "LC_AUTO_EXPIRED",
                    "Auto-expired LC " + lc.getLcNumber() + " (expiryDate=" + lc.getExpiryDate()
                            + "). Released remaining facility limit.",
                    null);
            count++;
            logger.info("LC auto-expired: lcNumber='{}', expiryDate={}", lc.getLcNumber(), lc.getExpiryDate());
        }
        logger.info("Auto-expiry sweep complete: {} LCs expired", count);
        return count;
    }

    /**
     * Releases the still-blocked (un-drawn) portion of an LC's amount back to its
     * credit facility. Safe to call for any LC status; only the outstanding
     * exposure (amount - drawnAmount) is released, bounded by the facility's
     * current utilization.
     */
    private void releaseRemainingFacilityLimit(LetterOfCredit lc) {
        CreditFacility facility = lc.getCreditFacility();
        if (facility == null) {
            return;
        }
        BigDecimal drawn = lc.getDrawnAmount() == null ? BigDecimal.ZERO : lc.getDrawnAmount();
        BigDecimal remaining = lc.getAmount().subtract(drawn);
        if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        BigDecimal releaseAmount = remaining.min(facility.getUtilizedAmount());
        facility.setUtilizedAmount(facility.getUtilizedAmount().subtract(releaseAmount));
        facilityRepository.save(facility);
        logger.info("Released remaining facility limit for LC='{}': released={}, facilityId={}, newUtilized={}",
                lc.getLcNumber(), releaseAmount, facility.getId(), facility.getUtilizedAmount());
    }

    // ─── Getters ──────────────────────────────────────────────────────────────

    public List<LCAmendment> getAmendments(Long lcId) {
        logger.debug("Fetching amendments for lcId={}", lcId);
        return amendmentRepository.findByLcIdOrderByAmendmentNumberDesc(lcId);
    }

    public List<LCDrawing> getDrawings(Long lcId) {
        logger.debug("Fetching drawings for lcId={}", lcId);
        return drawingRepository.findByLcIdOrderByPresentationDateDesc(lcId);
    }
}
