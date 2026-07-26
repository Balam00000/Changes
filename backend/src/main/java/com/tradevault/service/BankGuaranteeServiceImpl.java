package com.tradevault.service;

import com.tradevault.entity.*;
import com.tradevault.entity.enums.BankGuaranteeStatus;
import com.tradevault.entity.enums.BGClaimStatus;
import com.tradevault.entity.enums.BGType;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class BankGuaranteeServiceImpl implements BankGuaranteeService {

    private static final Logger logger = LoggerFactory.getLogger(BankGuaranteeServiceImpl.class);

    private final BankGuaranteeRepository bgRepository;
    private final CreditFacilityRepository facilityRepository;
    private final CorporateClientRepository clientRepository;
    private final BGClaimRepository claimRepository;
    private final AuditLogService auditLogService;
    private final SanctionsScreeningService sanctionsScreeningService;
    private final SanctionsScreeningRepository sanctionsScreeningRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public BankGuaranteeServiceImpl(
            BankGuaranteeRepository bgRepository,
            CreditFacilityRepository facilityRepository,
            CorporateClientRepository clientRepository,
            BGClaimRepository claimRepository,
            AuditLogService auditLogService,
            SanctionsScreeningService sanctionsScreeningService,
            SanctionsScreeningRepository sanctionsScreeningRepository,
            UserRepository userRepository,
            NotificationService notificationService) {
        this.bgRepository = bgRepository;
        this.facilityRepository = facilityRepository;
        this.clientRepository = clientRepository;
        this.claimRepository = claimRepository;
        this.auditLogService = auditLogService;
        this.sanctionsScreeningService = sanctionsScreeningService;
        this.sanctionsScreeningRepository = sanctionsScreeningRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    // ─── Read Operations ─────────────────────────────────────────────────────

    public List<BankGuarantee> getAllBGs() {
        logger.debug("Fetching all Bank Guarantees ordered by creation date");
        List<BankGuarantee> bgs = bgRepository.findAllByOrderByCreatedAtDesc();
        logger.info("Retrieved {} Bank Guarantees", bgs.size());
        return bgs;
    }

    public List<BankGuarantee> getBGsByClientId(Long clientId) {
        logger.debug("Fetching Bank Guarantees for clientId={}", clientId);
        List<BankGuarantee> bgs = bgRepository.findByClientId(clientId);
        logger.info("Retrieved {} Bank Guarantees for clientId={}", bgs.size(), clientId);
        return bgs;
    }

    public List<BankGuarantee> getBGsByRelationshipManagerId(Long rmId) {
        logger.debug("Fetching Bank Guarantees for relationshipManagerId={}", rmId);
        List<BankGuarantee> bgs = bgRepository.findByClientRelationshipManagerId(rmId);
        logger.info("Retrieved {} Bank Guarantees for relationshipManagerId={}", bgs.size(), rmId);
        return bgs;
    }

    public BankGuarantee getBGById(Long id) {
        logger.debug("Fetching Bank Guarantee with id={}", id);
        return bgRepository.findById(id)
                .orElseThrow(() -> {
                    logger.warn("Bank Guarantee not found with id={}", id);
                    return new ResourceNotFoundException("Bank Guarantee not found with id: " + id);
                });
    }

    // ─── Create BG ───────────────────────────────────────────────────────────

    @Transactional
    public BankGuarantee createBG(BankGuarantee bg, Long clientId, Long facilityId, String username) {
        logger.info("BG creation initiated by user='{}' for clientId={}, facilityId={}", username, clientId,
                facilityId);

        // BG-001: Basic field validations
        if (bg.getAmount() == null || bg.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            logger.warn("BG creation rejected: invalid amount={}", bg.getAmount());
            throw new BadRequestException("Bank Guarantee amount must be greater than zero");
        }
        if (bg.getBeneficiaryName() == null || bg.getBeneficiaryName().trim().isEmpty()) {
            logger.warn("BG creation rejected: missing beneficiary name");
            throw new BadRequestException("Beneficiary name is required");
        }
        // Issue date is set to today; expiry must be strictly after it
        LocalDate issueDate = LocalDate.now();
        if (bg.getExpiryDate() == null || !bg.getExpiryDate().isAfter(issueDate)) {
            logger.warn("BG creation rejected: expiryDate={} must be after issueDate={}", bg.getExpiryDate(),
                    issueDate);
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

        // BG-001: Facility must be ACTIVE
        if (facility.getStatus() != CreditFacilityStatus.ACTIVE) {
            logger.warn("BG creation rejected: facilityId={} is not ACTIVE (status={})", facilityId,
                    facility.getStatus());
            throw new BadRequestException(
                    "Credit facility is not ACTIVE. Current status: " + facility.getStatus());
        }

        // Limit Check for BG
        BigDecimal availableLimit = facility.getLimitAmount().subtract(facility.getUtilizedAmount());
        logger.debug("BG facility limit check: requested={}, available={}, facilityId={}", bg.getAmount(),
                availableLimit, facilityId);
        if (bg.getAmount().compareTo(availableLimit) > 0) {
            logger.warn("Insufficient credit facility limit for BG. requested={}, available={}, facilityId={}",
                    bg.getAmount(), availableLimit, facilityId);
            throw new BadRequestException("Insufficient credit facility limit. Available: " + availableLimit + " USD");
        }

        bg.setClient(client);
        bg.setCreditFacility(facility);
        bg.setIssueDate(issueDate);
        bg.setStatus(BankGuaranteeStatus.DRAFT);

        if (bg.getBgNumber() == null || bg.getBgNumber().trim().isEmpty()) {
            bg.setBgNumber("BG-" + LocalDate.now().getYear() + "-"
                    + String.format("%04d", (int) (Math.random() * 9000 + 1000)));
        }

        BankGuarantee savedBG = bgRepository.save(bg);
        logger.info("Bank Guarantee created: bgNumber='{}', amount={} {}, clientId={}, by user='{}'",
                savedBG.getBgNumber(), savedBG.getAmount(), savedBG.getCurrency(), clientId, username);

        auditLogService.log(null, username, "BG_CREATION_DRAFT",
                "Created BG Draft: " + savedBG.getBgNumber() + " for " + savedBG.getAmount() + " "
                        + savedBG.getCurrency(),
                null);

        // Sanctions screening trigger
        logger.info("Triggering sanctions screening for BG beneficiary='{}'", bg.getBeneficiaryName());
        sanctionsScreeningService.screenEntity(bg.getBeneficiaryName(), "BENEFICIARY", "BG", savedBG.getBgNumber());

        return savedBG;
    }

    // ─── Status Update ────────────────────────────────────────────────────────

    @Transactional
    public BankGuarantee updateStatus(Long id, BankGuaranteeStatus status, String username) {
        logger.info("BG status update requested by user='{}': bgId={}, targetStatus='{}'", username, id, status);
        BankGuarantee bg = getBGById(id);
        BankGuaranteeStatus oldStatus = bg.getStatus();

        // Activation is restricted to ADMIN / Trade Operations (RM may approve but not activate).
        if (status == BankGuaranteeStatus.ACTIVE && oldStatus != BankGuaranteeStatus.ACTIVE) {
            String role = userRepository.findByUsername(username).map(User::getRole).orElse(null);
            if (!"ADMIN".equals(role) && !"OPERATIONS".equals(role)) {
                logger.warn("BG activation blocked: user='{}' role='{}' may not activate", username, role);
                throw new UnauthorizedAccessException(
                        "Only Admin or Trade Operations can activate. Relationship Managers can approve but not activate.");
            }
        }

        // COMPLIANCE HOLD check
        boolean hasComplianceHold = !sanctionsScreeningRepository
                .findByTransactionIdAndStatus(bg.getBgNumber(), SanctionsScreeningStatus.FLAGGED).isEmpty();
        if (hasComplianceHold) {
            logger.warn(
                    "COMPLIANCE HOLD: Status update blocked for BG='{}', user='{}'. Unresolved FLAGGED screening exists.",
                    bg.getBgNumber(), username);
            auditLogService.log(null, username, "COMPLIANCE_HOLD_BLOCKED",
                    "Blocked status update on BG " + bg.getBgNumber()
                            + " — open compliance hold (FLAGGED screening). Resolve via Compliance module first.",
                    null);
            throw new ComplianceHoldException(
                    "COMPLIANCE_HOLD: Bank Guarantee '" + bg.getBgNumber()
                            + "' has an unresolved sanctions screening flag. " +
                            "A Compliance Manager must clear or block this entity before status can be advanced.");
        }

        // BG-003: Enforce state-machine on allowed transitions
        validateStatusTransition(oldStatus, status);

        bg.setStatus(status);

        if (status == BankGuaranteeStatus.ACTIVE && oldStatus != BankGuaranteeStatus.ACTIVE) {
            logger.info("BG transitioning to ACTIVE — blocking facility limit. bgNumber='{}', amount={}",
                    bg.getBgNumber(), bg.getAmount());
            CreditFacility facility = bg.getCreditFacility();
            BigDecimal available = facility.getLimitAmount().subtract(facility.getUtilizedAmount());
            if (bg.getAmount().compareTo(available) > 0) {
                logger.warn("Facility limit exceeded during BG activation. bgNumber='{}', required={}, available={}",
                        bg.getBgNumber(), bg.getAmount(), available);
                throw new BadRequestException("Cannot activate BG: Facility limit exceeded. Available: " + available);
            }
            facility.setUtilizedAmount(facility.getUtilizedAmount().add(bg.getAmount()));
            facilityRepository.save(facility);
            logger.info("Facility limit updated for BG activation: facilityId={}, newUtilized={}", facility.getId(),
                    facility.getUtilizedAmount());
        } else if ((status == BankGuaranteeStatus.RELEASED || status == BankGuaranteeStatus.EXPIRED)
                && oldStatus == BankGuaranteeStatus.ACTIVE) {
            logger.info("BG {} — refunding facility limit. bgNumber='{}', amount={}", status, bg.getBgNumber(),
                    bg.getAmount());
            CreditFacility facility = bg.getCreditFacility();
            BigDecimal refundAmount = bg.getAmount().min(facility.getUtilizedAmount());
            facility.setUtilizedAmount(facility.getUtilizedAmount().subtract(refundAmount));
            facilityRepository.save(facility);
            logger.info("Facility limit refunded: facilityId={}, refunded={}, newUtilized={}", facility.getId(),
                    refundAmount, facility.getUtilizedAmount());
        }

        BankGuarantee updated = bgRepository.save(bg);
        logger.info("BG status updated: bgNumber='{}', from='{}' to='{}', by user='{}'",
                bg.getBgNumber(), oldStatus, status, username);
        auditLogService.log(null, username, "BG_STATUS_UPDATE",
                "Updated BG status: " + bg.getBgNumber() + " from " + oldStatus + " to " + status, null);

        try {
            if (status == BankGuaranteeStatus.ACTIVE) {
                notificationService.sendNotification(
                        bg.getClient().getId(),
                        "Bank Guarantee Active",
                        "Your Bank Guarantee " + bg.getBgNumber() + " is now ACTIVE.",
                        "BANK_GUARANTEE");
            } else if (status == BankGuaranteeStatus.RELEASED) {
                notificationService.sendNotification(
                        bg.getClient().getId(),
                        "Bank Guarantee Released",
                        "Your Bank Guarantee " + bg.getBgNumber() + " has been released.",
                        "BANK_GUARANTEE");
            } else {
                notificationService.sendNotification(
                        bg.getClient().getId(),
                        "Bank Guarantee Status Updated",
                        "Your Bank Guarantee " + bg.getBgNumber() + " status has been updated from " + oldStatus
                                + " to " + status + ".",
                        "BANK_GUARANTEE");
            }
        } catch (Exception e) {
            logger.error("Failed to send BG status notification for bgId={}: {}", bg.getId(), e.getMessage(), e);
        }

        return updated;
    }

    /**
     * BG-003: Validates that a status transition is permitted by the BG lifecycle
     * state-machine. Throws {@link BadRequestException} (HTTP 400) on an illegal
     * transition.
     *
     * Allowed transitions:
     * PENDING_APPROVAL -> APPROVED | REJECTED
     * APPROVED         -> ACTIVE
     * ACTIVE           -> RELEASED | EXPIRED | CLAIMED
     * CLAIMED          -> DISCHARGED
     * RELEASED         -> CLOSED
     * EXPIRED          -> CLOSED
     */
    private void validateStatusTransition(BankGuaranteeStatus from, BankGuaranteeStatus to) {
        boolean allowed;
        switch (from) {
            case PENDING_APPROVAL:
                allowed = (to == BankGuaranteeStatus.APPROVED || to == BankGuaranteeStatus.REJECTED);
                break;
            case APPROVED:
                allowed = (to == BankGuaranteeStatus.ACTIVE);
                break;
            case ACTIVE:
                allowed = (to == BankGuaranteeStatus.RELEASED || to == BankGuaranteeStatus.EXPIRED
                        || to == BankGuaranteeStatus.CLAIMED);
                break;
            case CLAIMED:
                allowed = (to == BankGuaranteeStatus.DISCHARGED);
                break;
            case RELEASED:
            case EXPIRED:
                allowed = (to == BankGuaranteeStatus.CLOSED);
                break;
            default:
                allowed = false;
        }
        if (!allowed) {
            logger.warn("Invalid BG status transition attempted: {} -> {}", from, to);
            throw new InvalidStatusTransitionException("Invalid Bank Guarantee status transition: " + from + " -> " + to);
        }
    }

    // ─── Submit for Approval ──────────────────────────────────────────────────

    @Transactional
    public BankGuarantee submitForApproval(Long id, String username) {
        logger.info("BG submitted for approval by user='{}': bgId={}", username, id);
        BankGuarantee bg = getBGById(id);
        if (bg.getStatus() != BankGuaranteeStatus.DRAFT) {
            logger.warn("Cannot submit non-DRAFT BG for approval: bgId={}, currentStatus='{}'", id, bg.getStatus());
            throw new BadRequestException(
                    "Only DRAFT guarantees can be submitted for approval. Current status: " + bg.getStatus());
        }
        bg.setStatus(BankGuaranteeStatus.PENDING_APPROVAL);
        BankGuarantee updated = bgRepository.save(bg);
        logger.info("BG submitted for approval: bgNumber='{}', status changed to PENDING_APPROVAL", bg.getBgNumber());
        auditLogService.log(null, username, "BG_SUBMITTED_FOR_APPROVAL",
                "Client submitted BG for Operations review: " + bg.getBgNumber(), null);

        try {
            List<User> opsUsers = userRepository.findByRole("OPERATIONS");
            List<Long> opsUserIds = opsUsers.stream().map(User::getId).collect(Collectors.toList());
            notificationService.broadcastNotification(
                    opsUserIds,
                    "BG Approval Required",
                    "Bank Guarantee " + bg.getBgNumber() + " has been submitted for approval by " + username + ".",
                    "APPROVAL");
        } catch (Exception e) {
            logger.error("Failed to send BG submission notification for bgId={}: {}", bg.getId(), e.getMessage(), e);
        }

        return updated;
    }

    // ─── Claims ───────────────────────────────────────────────────────────────

    @Transactional
    public BGClaim fileClaim(Long bgId, BigDecimal amount, String paymentDetails, String username) {
        logger.info("BG claim filed by user='{}': bgId={}, claimAmount={}", username, bgId, amount);
        BankGuarantee bg = getBGById(bgId);

        // BG-004: A claim can only be filed against an ACTIVE guarantee
        if (bg.getStatus() != BankGuaranteeStatus.ACTIVE) {
            logger.warn("Claim rejected: BG '{}' is not ACTIVE (status={})", bg.getBgNumber(), bg.getStatus());
            throw new BadRequestException(
                    "Claims can only be filed against ACTIVE Bank Guarantees. Current status: " + bg.getStatus());
        }

        // BG-004: Claim amount must not exceed the guaranteed amount
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            logger.warn("Claim rejected: invalid claim amount={}", amount);
            throw new BadRequestException("Claim amount must be greater than zero");
        }
        if (amount.compareTo(bg.getAmount()) > 0) {
            logger.warn("Claim rejected: claimAmount={} exceeds BG amount={} for BG '{}'", amount, bg.getAmount(),
                    bg.getBgNumber());
            throw new BadRequestException(
                    "Claim amount (" + amount + ") cannot exceed the Bank Guarantee amount (" + bg.getAmount() + ")");
        }

        // BG-004: Claim must be within the claim period (expiry + claimPeriodDays)
        int claimPeriodDays = bg.getClaimPeriodDays() != null ? bg.getClaimPeriodDays() : 0;
        LocalDate claimDeadline = bg.getExpiryDate().plusDays(claimPeriodDays);
        if (LocalDate.now().isAfter(claimDeadline)) {
            logger.warn("Claim rejected: claim period elapsed for BG '{}'. deadline={}, today={}", bg.getBgNumber(),
                    claimDeadline, LocalDate.now());
            throw new BadRequestException(
                    "Claim period has elapsed. Claims must be filed on or before " + claimDeadline);
        }

        // Step 1 of the claim workflow: the client uploads supporting documents. The claim is created in
        // DOCUMENTS_SUBMITTED state with the Claim (submit) action disabled until an RM/Admin reviews and
        // enables it. The BG stays ACTIVE until the client actually submits the enabled claim.
        BGClaim claim = new BGClaim();
        claim.setBg(bg);
        claim.setClaimRef("CLM-" + bg.getBgNumber() + "-" + System.currentTimeMillis() % 10000);
        claim.setAmount(amount);
        claim.setClaimDate(LocalDate.now());
        claim.setStatus(BGClaimStatus.DOCUMENTS_SUBMITTED);
        claim.setClaimEnabled(false);
        claim.setPaymentDetails(paymentDetails);

        BGClaim saved = claimRepository.save(claim);
        logger.info("BG claim documents submitted: claimRef='{}', bgNumber='{}', amount={}", saved.getClaimRef(),
                bg.getBgNumber(), amount);

        auditLogService.log(null, username, "BG_CLAIM_DOCUMENTS_SUBMITTED",
                "Submitted claim documents: " + saved.getClaimRef() + " of " + amount + " " + bg.getCurrency()
                        + " against BG " + bg.getBgNumber() + " (awaiting RM/Admin enablement)",
                null);

        // Notify the RM (if any) and Operations that documents are awaiting review/enablement.
        try {
            List<Long> reviewerIds = userRepository.findByRole("OPERATIONS").stream()
                    .map(User::getId).collect(Collectors.toList());
            Long rmId = bg.getClient() != null ? bg.getClient().getRelationshipManagerId() : null;
            if (rmId != null && !reviewerIds.contains(rmId)) {
                reviewerIds = new java.util.ArrayList<>(reviewerIds);
                reviewerIds.add(rmId);
            }
            notificationService.broadcastNotification(
                    reviewerIds,
                    "BG Claim Documents Submitted",
                    "Claim " + saved.getClaimRef() + " of " + amount + " " + bg.getCurrency()
                            + " on Bank Guarantee " + bg.getBgNumber()
                            + " has documents awaiting review. Enable the claim once verified.",
                    "ALERT");
        } catch (Exception e) {
            logger.error("Failed to send BG claim documents notification for bgId={}: {}", bg.getId(), e.getMessage(), e);
        }

        return saved;
    }

    @Transactional
    public BGClaim enableClaim(Long claimId, String username) {
        logger.info("Enabling BG claim claimId={} by user='{}'", claimId, username);
        BGClaim claim = claimRepository.findById(claimId)
                .orElseThrow(() -> new ResourceNotFoundException("BG claim not found"));
        if (claim.getStatus() != BGClaimStatus.DOCUMENTS_SUBMITTED) {
            throw new BadRequestException(
                    "Only a claim with submitted documents can be enabled (current status: " + claim.getStatus() + ").");
        }
        claim.setClaimEnabled(true);
        Long reviewerId = userRepository.findByUsername(username).map(User::getId).orElse(null);
        claim.setReviewedById(reviewerId);
        BGClaim saved = claimRepository.save(claim);

        auditLogService.log(null, username, "BG_CLAIM_ENABLED",
                "Enabled claim " + saved.getClaimRef() + " for submission by the client.", null);

        try {
            if (claim.getBg().getClient() != null) {
                notificationService.sendNotification(
                        claim.getBg().getClient().getId(),
                        "BG Claim Ready to Submit",
                        "Your documents for claim " + saved.getClaimRef() + " on Bank Guarantee "
                                + claim.getBg().getBgNumber() + " have been reviewed. You can now submit the claim.",
                        "BANK_GUARANTEE");
            }
        } catch (Exception e) {
            logger.error("Failed to send BG claim enabled notification for claimId={}: {}", claimId, e.getMessage(), e);
        }
        return saved;
    }

    @Transactional
    public BGClaim submitClaim(Long claimId, String username) {
        logger.info("Submitting BG claim claimId={} by user='{}'", claimId, username);
        BGClaim claim = claimRepository.findById(claimId)
                .orElseThrow(() -> new ResourceNotFoundException("BG claim not found"));
        if (claim.getStatus() != BGClaimStatus.DOCUMENTS_SUBMITTED) {
            throw new BadRequestException(
                    "This claim has already been submitted (current status: " + claim.getStatus() + ").");
        }
        if (!claim.isClaimEnabled()) {
            throw new BadRequestException(
                    "The claim has not yet been enabled. An RM or Admin must review your documents first.");
        }

        claim.setStatus(BGClaimStatus.PENDING);
        BGClaim saved = claimRepository.save(claim);

        // Now the guarantee moves into the CLAIMED state and the claim enters the approval workflow.
        BankGuarantee bg = claim.getBg();
        if (bg.getStatus() == BankGuaranteeStatus.ACTIVE) {
            bg.setStatus(BankGuaranteeStatus.CLAIMED);
            bgRepository.save(bg);
            logger.info("BG '{}' status set to CLAIMED after claim '{}' submitted", bg.getBgNumber(), saved.getClaimRef());
        }

        auditLogService.log(null, username, "BG_CLAIM_SUBMITTED",
                "Client submitted claim " + saved.getClaimRef() + " of " + saved.getAmount() + " " + bg.getCurrency()
                        + " against BG " + bg.getBgNumber() + " for approval.",
                null);

        try {
            List<Long> opsUserIds = userRepository.findByRole("OPERATIONS").stream()
                    .map(User::getId).collect(Collectors.toList());
            notificationService.broadcastNotification(
                    opsUserIds,
                    "BG Claim Submitted",
                    "Claim " + saved.getClaimRef() + " on Bank Guarantee " + bg.getBgNumber()
                            + " has been submitted by the client and awaits approval.",
                    "ALERT");
        } catch (Exception e) {
            logger.error("Failed to send BG claim submitted notification for claimId={}: {}", claimId, e.getMessage(), e);
        }
        return saved;
    }

    @Transactional
    public BGClaim processClaim(Long claimId, String statusStr, String username) {
        logger.info("Processing BG claim claimId={} with status='{}' by user='{}'", claimId, statusStr, username);
        BGClaim claim = claimRepository.findById(claimId)
                .orElseThrow(() -> {
                    logger.warn("BG claim not found: claimId={}", claimId);
                    return new ResourceNotFoundException("BG claim not found");
                });

        BGClaimStatus requested = BGClaimStatus.valueOf(statusStr.toUpperCase());
        BGClaimStatus current = claim.getStatus();

        // BG-004: A finalised claim cannot be re-processed
        if (current == BGClaimStatus.HONOURED || current == BGClaimStatus.REJECTED) {
            logger.warn("Claim '{}' is already finalised ({}); cannot transition to {}", claim.getClaimRef(), current,
                    requested);
            throw new BadRequestException(
                    "Claim " + claim.getClaimRef() + " is already finalised (" + current + ")");
        }

        // A claim can only be approved/rejected after the client has submitted it (it must be past the
        // DOCUMENTS_SUBMITTED stage).
        if (current == BGClaimStatus.DOCUMENTS_SUBMITTED) {
            throw new BadRequestException(
                    "Claim " + claim.getClaimRef() + " has not been submitted yet and cannot be processed.");
        }

        switch (requested) {
            case APPROVED:
                // Approval settles the claim: move it to HONOURED and pay out
                claim.setStatus(BGClaimStatus.HONOURED);
                String paymentRef = "PAY-" + claim.getClaimRef() + "-" + (System.currentTimeMillis() % 100000);
                claim.setPaymentReference(paymentRef);

                BankGuarantee bg = claim.getBg();
                bg.setStatus(BankGuaranteeStatus.DISCHARGED);
                bgRepository.save(bg);
                logger.info("BG discharged after honoured claim: bgNumber='{}', claimRef='{}', paymentRef='{}'",
                        bg.getBgNumber(), claim.getClaimRef(), paymentRef);

                // Release facility utilization on honour
                CreditFacility facility = bg.getCreditFacility();
                BigDecimal releaseAmount = bg.getAmount().min(facility.getUtilizedAmount());
                facility.setUtilizedAmount(facility.getUtilizedAmount().subtract(releaseAmount));
                facilityRepository.save(facility);
                logger.info("Facility limit released after BG claim honour: facilityId={}, released={}",
                        facility.getId(), releaseAmount);

                auditLogService.log(null, username, "BG_CLAIM_HONOURED",
                        "Honoured BG Claim: " + claim.getClaimRef() + " of " + claim.getAmount()
                                + " USD. Payment ref " + paymentRef + ". BG discharged.",
                        null);
                break;
            case REJECTED:
                claim.setStatus(BGClaimStatus.REJECTED);
                logger.info("BG claim rejected and closed: claimRef='{}'", claim.getClaimRef());
                auditLogService.log(null, username, "BG_CLAIM_REJECTED",
                        "Rejected BG Claim: " + claim.getClaimRef() + " of " + claim.getAmount() + " USD.", null);
                break;
            case DISPUTED:
                claim.setStatus(BGClaimStatus.DISPUTED);
                logger.info("BG claim marked DISPUTED and escalated: claimRef='{}'", claim.getClaimRef());
                auditLogService.log(null, username, "BG_CLAIM_DISPUTED",
                        "Disputed BG Claim: " + claim.getClaimRef() + " escalated for review.", null);
                break;
            case UNDER_REVIEW:
                claim.setStatus(BGClaimStatus.UNDER_REVIEW);
                logger.info("BG claim moved to UNDER_REVIEW: claimRef='{}'", claim.getClaimRef());
                break;
            default:
                logger.warn("Unsupported claim transition: {} -> {}", current, requested);
                throw new BadRequestException(
                        "Unsupported BG claim status transition: " + current + " -> " + requested);
        }

        BGClaim result = claimRepository.save(claim);
        logger.info("BG claim processed: claimRef='{}', finalStatus='{}'", claim.getClaimRef(), claim.getStatus());

        try {
            notificationService.sendNotification(
                    claim.getBg().getClient().getId(),
                    "BG Claim Processed",
                    "The claim " + claim.getClaimRef() + " against Bank Guarantee " + claim.getBg().getBgNumber()
                            + " has been " + claim.getStatus() + ".",
                    "BANK_GUARANTEE");
        } catch (Exception e) {
            logger.error("Failed to send BG claim processed notification for claimId={}: {}", claim.getId(),
                    e.getMessage(), e);
        }

        return result;
    }

    public List<BGClaim> getClaims(Long bgId) {
        logger.debug("Fetching claims for bgId={}", bgId);
        return claimRepository.findByBgId(bgId);
    }
}
