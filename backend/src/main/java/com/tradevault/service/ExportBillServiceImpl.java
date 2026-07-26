package com.tradevault.service;

import com.tradevault.entity.*;
import com.tradevault.entity.enums.ExportBillStatus;
import com.tradevault.entity.enums.ExportBillType;
import com.tradevault.entity.enums.CollectionInstructionStatus;
import com.tradevault.entity.enums.CollectionInstructionType;
import com.tradevault.entity.enums.LetterOfCreditStatus;
import com.tradevault.entity.enums.SanctionsScreeningStatus;
import com.tradevault.exception.BadRequestException;
import com.tradevault.exception.ComplianceHoldException;
import com.tradevault.exception.InvalidStatusTransitionException;
import com.tradevault.exception.ResourceNotFoundException;
import com.tradevault.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

@Service
public class ExportBillServiceImpl implements ExportBillService {

    private static final Logger logger = LoggerFactory.getLogger(ExportBillServiceImpl.class);

    private final ExportBillRepository billRepository;
    private final CollectionInstructionRepository instructionRepository;
    private final CorporateClientRepository clientRepository;
    private final LetterOfCreditRepository lcRepository;
    private final BillPaymentRepository billPaymentRepository;
    private final AuditLogService auditLogService;
    private final SanctionsScreeningService sanctionsScreeningService;
    private final SanctionsScreeningRepository sanctionsScreeningRepository;
    private final NotificationService notificationService;

    public ExportBillServiceImpl(
            ExportBillRepository billRepository,
            CollectionInstructionRepository instructionRepository,
            CorporateClientRepository clientRepository,
            LetterOfCreditRepository lcRepository,
            BillPaymentRepository billPaymentRepository,
            AuditLogService auditLogService,
            SanctionsScreeningService sanctionsScreeningService,
            SanctionsScreeningRepository sanctionsScreeningRepository,
            NotificationService notificationService) {
        this.billRepository = billRepository;
        this.instructionRepository = instructionRepository;
        this.clientRepository = clientRepository;
        this.lcRepository = lcRepository;
        this.billPaymentRepository = billPaymentRepository;
        this.auditLogService = auditLogService;
        this.sanctionsScreeningService = sanctionsScreeningService;
        this.sanctionsScreeningRepository = sanctionsScreeningRepository;
        this.notificationService = notificationService;
    }

    // ─── Export Bill Read Operations ─────────────────────────────────────────

    public List<ExportBill> getAllBills() {
        logger.debug("Fetching all Export Bills ordered by creation date");
        List<ExportBill> bills = billRepository.findAllByOrderByCreatedAtDesc();
        logger.info("Retrieved {} Export Bills", bills.size());
        return bills;
    }

    public List<ExportBill> getBillsByClientId(Long clientId) {
        logger.debug("Fetching Export Bills for clientId={}", clientId);
        List<ExportBill> bills = billRepository.findByClientId(clientId);
        logger.info("Retrieved {} Export Bills for clientId={}", bills.size(), clientId);
        return bills;
    }

    public List<ExportBill> getBillsByRelationshipManagerId(Long rmId) {
        logger.debug("Fetching Export Bills for relationshipManagerId={}", rmId);
        List<ExportBill> bills = billRepository.findByClientRelationshipManagerId(rmId);
        logger.info("Retrieved {} Export Bills for relationshipManagerId={}", bills.size(), rmId);
        return bills;
    }

    public ExportBill getBillById(Long id) {
        logger.debug("Fetching Export Bill with id={}", id);
        return billRepository.findById(id)
                .orElseThrow(() -> {
                    logger.warn("Export Bill not found with id={}", id);
                    return new ResourceNotFoundException("Export Bill not found");
                });
    }

    // ─── Create Export Bill ───────────────────────────────────────────────────

    @Transactional
    public ExportBill createBill(ExportBill bill, Long clientId, String username) {
        logger.info("Export Bill creation initiated by user='{}' for clientId={}", username, clientId);

        CorporateClient client = clientRepository.findById(clientId)
                .orElseThrow(() -> {
                    logger.error("Client not found for bill creation: clientId={}", clientId);
                    return new ResourceNotFoundException("Client not found");
                });

        bill.setClient(client);

        // BILL-001: if the bill references an LC, it must exist and be ACTIVE
        if (bill.getLc() != null && bill.getLc().getId() != null) {
            LetterOfCredit lc = lcRepository.findById(bill.getLc().getId())
                    .orElseThrow(() -> {
                        logger.error("Referenced LC not found for bill creation: lcId={}", bill.getLc().getId());
                        return new BadRequestException("Referenced Letter of Credit not found");
                    });
            if (lc.getStatus() != LetterOfCreditStatus.ACTIVE) {
                logger.warn("Referenced LC '{}' is not ACTIVE (status={}); rejecting bill creation",
                        lc.getLcNumber(), lc.getStatus());
                throw new BadRequestException(
                        "Referenced Letter of Credit '" + lc.getLcNumber() + "' must be ACTIVE. Current status: " + lc.getStatus());
            }
            bill.setLc(lc);
        }

        bill.setStatus(ExportBillStatus.INITIATED);
        if (bill.getPaidAmount() == null) {
            bill.setPaidAmount(BigDecimal.ZERO);
        }
        bill.setTrackingStatus("DOCUMENTS_PREPARED");

        if (bill.getBillNumber() == null || bill.getBillNumber().trim().isEmpty()) {
            bill.setBillNumber("EXP-BILL-" + String.format("%04d", (int)(Math.random() * 9000 + 1000)));
        }

        ExportBill saved = billRepository.save(bill);
        logger.info("Export Bill created: billNumber='{}', amount={} {}, drawee='{}', clientId={}, by user='{}'",
                saved.getBillNumber(), saved.getAmount(), saved.getCurrency(), saved.getDraweeName(), clientId, username);

        auditLogService.log(null, username, "EXPORT_BILL_CREATED",
                "Created export bill: " + saved.getBillNumber() + " for " + saved.getAmount(), null);

        // Sanctions screening for both parties: drawer and drawee (BILL-001)
        logger.info("Triggering sanctions screening for export bill drawer='{}' and drawee='{}'",
                bill.getDrawerName(), bill.getDraweeName());
        sanctionsScreeningService.screenEntity(bill.getDrawerName(), "DRAWER", "EXPORT_BILL", saved.getBillNumber());
        sanctionsScreeningService.screenEntity(bill.getDraweeName(), "DRAWEE", "EXPORT_BILL", saved.getBillNumber());

        notifyBillEvent(saved, "Export Bill Created — " + saved.getBillNumber(),
                "Export Bill " + saved.getBillNumber() + " (Amount: " + saved.getAmount() + " " + saved.getCurrency()
                        + ") has been created and is now INITIATED.");

        return saved;
    }

    // ─── Update Bill Status ───────────────────────────────────────────────────

    @Transactional
    public ExportBill updateBillStatus(Long id, ExportBillStatus status, String trackingStatus, String username) {
        logger.info("Export Bill status update requested by user='{}': billId={}, targetStatus='{}'", username, id, status);
        ExportBill bill = getBillById(id);

        // COMPLIANCE HOLD check
        boolean hasComplianceHold = !sanctionsScreeningRepository
                .findByTransactionIdAndStatus(bill.getBillNumber(), SanctionsScreeningStatus.FLAGGED).isEmpty();
        if (hasComplianceHold) {
            logger.warn("COMPLIANCE HOLD: Status update blocked for bill='{}', user='{}'. Unresolved FLAGGED screening exists.",
                    bill.getBillNumber(), username);
            auditLogService.log(null, username, "COMPLIANCE_HOLD_BLOCKED",
                    "Blocked status update on bill " + bill.getBillNumber() + " — open compliance hold (FLAGGED screening). Resolve via Compliance module first.", null);
            throw new ComplianceHoldException(
                    "COMPLIANCE_HOLD: Export Bill '" + bill.getBillNumber() + "' has an unresolved sanctions screening flag. " +
                    "A Compliance Manager must clear or block this entity before status can be advanced.");
        }

        ExportBillStatus oldStatus = bill.getStatus();
        validateBillTransition(oldStatus, status, bill.getBillNumber(), username);
        bill.setStatus(status);
        if (trackingStatus != null) {
            bill.setTrackingStatus(trackingStatus);
            logger.debug("Export Bill tracking status updated to '{}' for billNumber='{}'", trackingStatus, bill.getBillNumber());
        }

        ExportBill saved = billRepository.save(bill);
        logger.info("Export Bill status updated: billNumber='{}', from='{}' to='{}', by user='{}'",
                bill.getBillNumber(), oldStatus, status, username);
        auditLogService.log(null, username, "EXPORT_BILL_STATUS_UPDATE",
                "Updated export bill " + bill.getBillNumber() + " status to: " + status, null);

        if (status == ExportBillStatus.ACCEPTED && oldStatus != ExportBillStatus.ACCEPTED) {
            notifyBillEvent(saved, "Export Bill Accepted — " + saved.getBillNumber(),
                    "Export Bill " + saved.getBillNumber() + " has been ACCEPTED by the drawee/collecting bank.");
        } else if (status == ExportBillStatus.PAID && oldStatus != ExportBillStatus.PAID) {
            notifyBillEvent(saved, "Export Bill Paid — " + saved.getBillNumber(),
                    "Export Bill " + saved.getBillNumber() + " has been marked PAID.");
        }

        return saved;
    }

    // ─── Collection Instruction Read Operations ───────────────────────────────

    public List<CollectionInstruction> getAllInstructions() {
        logger.debug("Fetching all Collection Instructions ordered by creation date");
        List<CollectionInstruction> instructions = instructionRepository.findAllByOrderByCreatedAtDesc();
        logger.info("Retrieved {} Collection Instructions", instructions.size());
        return instructions;
    }

    public List<CollectionInstruction> getInstructionsByClientId(Long clientId) {
        logger.debug("Fetching Collection Instructions for clientId={}", clientId);
        List<CollectionInstruction> instructions = instructionRepository.findByClientId(clientId);
        logger.info("Retrieved {} Collection Instructions for clientId={}", instructions.size(), clientId);
        return instructions;
    }

    public List<CollectionInstruction> getInstructionsByRelationshipManagerId(Long rmId) {
        logger.debug("Fetching Collection Instructions for relationshipManagerId={}", rmId);
        List<CollectionInstruction> instructions = instructionRepository.findByClientRelationshipManagerId(rmId);
        logger.info("Retrieved {} Collection Instructions for relationshipManagerId={}", instructions.size(), rmId);
        return instructions;
    }

    // ─── Create Collection Instruction ────────────────────────────────────────

    @Transactional
    public CollectionInstruction createInstruction(CollectionInstruction instruction, Long clientId, String username) {
        logger.info("Collection Instruction creation initiated by user='{}' for clientId={}", username, clientId);

        CorporateClient client = clientRepository.findById(clientId)
                .orElseThrow(() -> {
                    logger.error("Client not found for collection instruction creation: clientId={}", clientId);
                    return new ResourceNotFoundException("Client not found");
                });

        instruction.setClient(client);
        instruction.setStatus(CollectionInstructionStatus.PENDING);

        if (instruction.getInstructionRef() == null || instruction.getInstructionRef().trim().isEmpty()) {
            instruction.setInstructionRef("COL-INST-" + String.format("%03d", (int)(Math.random() * 900 + 100)));
        }

        CollectionInstruction saved = instructionRepository.save(instruction);
        logger.info("Collection Instruction created: instructionRef='{}', amount={}, drawee='{}', clientId={}, by user='{}'",
                saved.getInstructionRef(), saved.getAmount(), instruction.getDraweeName(), clientId, username);

        auditLogService.log(null, username, "COLLECTION_INSTRUCTION_CREATED",
                "Created Collection Instruction: " + saved.getInstructionRef() + " for " + saved.getAmount(), null);

        // Sanctions screening for drawee
        logger.info("Triggering sanctions screening for collection drawee='{}'", instruction.getDraweeName());
        sanctionsScreeningService.screenEntity(instruction.getDraweeName(), "DRAWEE", "COLLECTION", saved.getInstructionRef());

        return saved;
    }

    // ─── Update Collection Instruction Status ─────────────────────────────────

    @Transactional
    public CollectionInstruction updateInstructionStatus(Long id, CollectionInstructionStatus status, String username) {
        logger.info("Collection Instruction status update requested by user='{}': instructionId={}, targetStatus='{}'", username, id, status);
        CollectionInstruction instruction = instructionRepository.findById(id)
                .orElseThrow(() -> {
                    logger.warn("Collection Instruction not found: id={}", id);
                    return new ResourceNotFoundException("Collection instruction not found");
                });

        // COMPLIANCE HOLD check
        boolean hasComplianceHold = !sanctionsScreeningRepository
                .findByTransactionIdAndStatus(instruction.getInstructionRef(), SanctionsScreeningStatus.FLAGGED).isEmpty();
        if (hasComplianceHold) {
            logger.warn("COMPLIANCE HOLD: Status update blocked for collection='{}', user='{}'. Unresolved FLAGGED screening exists.",
                    instruction.getInstructionRef(), username);
            auditLogService.log(null, username, "COMPLIANCE_HOLD_BLOCKED",
                    "Blocked status update on collection " + instruction.getInstructionRef() + " — open compliance hold (FLAGGED screening). Resolve via Compliance module first.", null);
            throw new ComplianceHoldException(
                    "COMPLIANCE_HOLD: Collection Instruction '" + instruction.getInstructionRef() + "' has an unresolved sanctions screening flag. " +
                    "A Compliance Manager must clear or block this entity before status can be advanced.");
        }

        CollectionInstructionStatus oldStatus = instruction.getStatus();
        validateInstructionTransition(oldStatus, status, instruction.getInstructionRef(), username);
        instruction.setStatus(status);

        CollectionInstruction saved = instructionRepository.save(instruction);
        logger.info("Collection Instruction status updated: instructionRef='{}', from='{}' to='{}', by user='{}'",
                instruction.getInstructionRef(), oldStatus, status, username);
        auditLogService.log(null, username, "COLLECTION_INSTRUCTION_UPDATE",
                "Updated collection instruction " + instruction.getInstructionRef() + " status to: " + status, null);

        // BILL-002: when a collection instruction status changes, propagate to parent export bill
        if (instruction.getExportBill() != null) {
            ExportBill parentBill = instruction.getExportBill();
            if (status == CollectionInstructionStatus.SETTLED || status == CollectionInstructionStatus.COLLECTED) {
                parentBill.setStatus(ExportBillStatus.PAID);
                billRepository.save(parentBill);
                logger.info("Parent Export Bill '{}' marked PAID due to settled instruction '{}'",
                        parentBill.getBillNumber(), instruction.getInstructionRef());
            } else if (status == CollectionInstructionStatus.DISPUTED) {
                parentBill.setStatus(ExportBillStatus.DISHONOURED);
                billRepository.save(parentBill);
                logger.info("Parent Export Bill '{}' marked DISHONOURED due to disputed instruction '{}'",
                        parentBill.getBillNumber(), instruction.getInstructionRef());
            } else if (status == CollectionInstructionStatus.RETURNED) {
                parentBill.setStatus(ExportBillStatus.RETURNED);
                billRepository.save(parentBill);
                logger.info("Parent Export Bill '{}' marked RETURNED due to returned instruction '{}'",
                        parentBill.getBillNumber(), instruction.getInstructionRef());
            } else if (status == CollectionInstructionStatus.SENT || status == CollectionInstructionStatus.ACKNOWLEDGED_BY_BANK) {
                parentBill.setStatus(ExportBillStatus.SENT_FOR_COLLECTION);
                billRepository.save(parentBill);
            }
        }

        return saved;
    }

    @Transactional
    public ExportBill issueCollection(Long billId, String username) {
        logger.info("Issue collection requested for billId={} by username='{}'", billId, username);
        ExportBill bill = getBillById(billId);
        bill.setStatus(ExportBillStatus.LODGED);
        bill.setTrackingStatus("DOCUMENT_COLLECTION_ISSUED");
        ExportBill saved = billRepository.save(bill);

        // Ensure collection instruction exists
        List<CollectionInstruction> existing = instructionRepository.findByClientId(bill.getClient().getId());
        CollectionInstruction col = existing.stream()
                .filter(c -> c.getExportBill() != null && c.getExportBill().getId().equals(billId))
                .findFirst()
                .orElse(null);

        if (col == null) {
            col = new CollectionInstruction();
            col.setClient(bill.getClient());
            col.setExportBill(bill);
            col.setInstructionRef("COL-" + bill.getBillNumber());
            col.setAmount(bill.getAmount());
            col.setCurrency(bill.getCurrency());
            col.setTenureType("SIGHT");
            col.setInstructionType(CollectionInstructionType.DP);
            col.setDraweeName(bill.getDraweeName());
            col.setInstructionDate(LocalDate.now());
            col.setStatus(CollectionInstructionStatus.PENDING);
            instructionRepository.save(col);
        }

        auditLogService.log(null, username, "ISSUE_COLLECTION", "Issued Document Collection for bill: " + bill.getBillNumber(), null);
        notifyBillEvent(saved, "Document Collection Issued", "Document Collection issued for Export Bill " + bill.getBillNumber());
        return saved;
    }

    @Transactional
    public ExportBill sendToBank(Long billId, String username) {
        logger.info("Send to Bank requested for billId={} by username='{}'", billId, username);
        ExportBill bill = getBillById(billId);
        bill.setStatus(ExportBillStatus.SENT_FOR_COLLECTION);
        bill.setTrackingStatus("SENT_TO_COLLECTING_BANK");
        ExportBill saved = billRepository.save(bill);

        List<CollectionInstruction> existing = instructionRepository.findByClientId(bill.getClient().getId());
        CollectionInstruction col = existing.stream()
                .filter(c -> c.getExportBill() != null && c.getExportBill().getId().equals(billId))
                .findFirst()
                .orElse(null);

        if (col == null) {
            col = new CollectionInstruction();
            col.setClient(bill.getClient());
            col.setExportBill(bill);
            col.setInstructionRef("COL-" + bill.getBillNumber());
            col.setAmount(bill.getAmount());
            col.setCurrency(bill.getCurrency());
            col.setTenureType("SIGHT");
            col.setInstructionType(CollectionInstructionType.DP);
            col.setDraweeName(bill.getDraweeName());
            col.setInstructionDate(LocalDate.now());
            col.setStatus(CollectionInstructionStatus.SENT);
        } else {
            col.setStatus(CollectionInstructionStatus.SENT);
        }
        instructionRepository.save(col);

        auditLogService.log(null, username, "SEND_TO_BANK", "Sent Document Collection to bank for bill: " + bill.getBillNumber(), null);
        notifyBillEvent(saved, "Document Collection Sent to Bank", "Export Bill " + bill.getBillNumber() + " sent to collecting bank.");
        return saved;
    }

    // ─── Payment & Settlement (BILL-003) ──────────────────────────────────────

    @Transactional
    public BillPayment recordPayment(Long billId, BigDecimal paymentAmount, LocalDate paymentDate,
                                     String paymentReference, String username) {
        logger.info("Bill payment recording requested by user='{}': billId={}, amount={}", username, billId, paymentAmount);
        ExportBill bill = getBillById(billId);

        if (paymentAmount == null || paymentAmount.compareTo(BigDecimal.ZERO) <= 0) {
            logger.warn("Invalid payment amount {} for billId={}", paymentAmount, billId);
            throw new BadRequestException("Payment amount must be greater than zero");
        }

        BigDecimal outstanding = bill.getOutstandingAmount();
        if (paymentAmount.compareTo(outstanding) > 0) {
            logger.warn("Payment amount {} exceeds outstanding {} for bill='{}'", paymentAmount, outstanding, bill.getBillNumber());
            throw new BadRequestException(
                    "Payment amount " + paymentAmount + " exceeds outstanding balance " + outstanding
                            + " for bill " + bill.getBillNumber());
        }

        BigDecimal currentPaid = bill.getPaidAmount() == null ? BigDecimal.ZERO : bill.getPaidAmount();
        BigDecimal newPaid = currentPaid.add(paymentAmount);
        bill.setPaidAmount(newPaid);

        String settlementType;
        if (newPaid.compareTo(bill.getAmount()) >= 0) {
            bill.setStatus(ExportBillStatus.PAID);
            settlementType = "FULL";
        } else {
            bill.setStatus(ExportBillStatus.PARTIALLY_PAID);
            settlementType = "PARTIAL";
        }

        BillPayment payment = new BillPayment();
        payment.setExportBill(bill);
        payment.setPaymentAmount(paymentAmount);
        payment.setPaymentDate(paymentDate != null ? paymentDate : LocalDate.now());
        payment.setPaymentReference(paymentReference);
        payment.setSettlementType(settlementType);

        BillPayment savedPayment = billPaymentRepository.save(payment);
        billRepository.save(bill);

        logger.info("Bill payment recorded: billNumber='{}', amount={}, paidTotal={}, settlementType='{}', newStatus='{}', by user='{}'",
                bill.getBillNumber(), paymentAmount, newPaid, settlementType, bill.getStatus(), username);
        auditLogService.log(null, username, "EXPORT_BILL_PAYMENT_RECORDED",
                "Recorded " + settlementType + " payment of " + paymentAmount + " " + bill.getCurrency()
                        + " on export bill " + bill.getBillNumber() + " (paid total " + newPaid + " of " + bill.getAmount() + ")", null);

        if ("FULL".equals(settlementType)) {
            notifyBillEvent(bill, "Export Bill Paid — " + bill.getBillNumber(),
                    "Export Bill " + bill.getBillNumber() + " has been fully PAID (" + newPaid + " " + bill.getCurrency() + ").");
        } else {
            notifyBillEvent(bill, "Export Bill Partially Paid — " + bill.getBillNumber(),
                    "A partial payment of " + paymentAmount + " " + bill.getCurrency() + " was recorded on Export Bill "
                            + bill.getBillNumber() + " (paid " + newPaid + " of " + bill.getAmount() + ").");
        }

        return savedPayment;
    }

    public List<BillPayment> getPaymentsByBillId(Long billId) {
        logger.debug("Fetching payments for billId={}", billId);
        List<BillPayment> payments = billPaymentRepository.findByExportBillId(billId);
        logger.info("Retrieved {} payments for billId={}", payments.size(), billId);
        return payments;
    }

    // ─── Overdue Detection (BILL-004) ─────────────────────────────────────────

    @Transactional
    public int markOverdueBills() {
        LocalDate today = LocalDate.now();
        logger.info("Overdue detection started: scanning export bills with maturityDate < {}", today);

        Set<ExportBillStatus> excluded = EnumSet.of(
                ExportBillStatus.PAID,
                ExportBillStatus.DISHONOURED,
                ExportBillStatus.RETURNED,
                ExportBillStatus.OVERDUE);

        int count = 0;
        for (ExportBill bill : billRepository.findAll()) {
            if (bill.getMaturityDate() != null
                    && bill.getMaturityDate().isBefore(today)
                    && !excluded.contains(bill.getStatus())) {

                ExportBillStatus previous = bill.getStatus();
                bill.setStatus(ExportBillStatus.OVERDUE);
                billRepository.save(bill);
                count++;
                logger.warn("Export bill '{}' marked OVERDUE (from '{}', maturityDate={})",
                        bill.getBillNumber(), previous, bill.getMaturityDate());
                auditLogService.log(null, "SYSTEM", "EXPORT_BILL_OVERDUE",
                        "Export bill " + bill.getBillNumber() + " marked OVERDUE (matured " + bill.getMaturityDate() + ")", null);
                notifyOverdue(bill);
            }
        }

        logger.info("Overdue detection complete: {} export bill(s) marked OVERDUE", count);
        return count;
    }

    /**
     * Sends a lifecycle notification to the export bill's client (and their RM, if assigned).
     * Failures are logged and swallowed so a notification problem never rolls back the business action.
     */
    private void notifyBillEvent(ExportBill bill, String title, String message) {
        try {
            if (bill.getClient() != null) {
                notificationService.sendNotification(bill.getClient().getId(), title, message, "EXPORT_BILL");
                Long rmId = bill.getClient().getRelationshipManagerId();
                if (rmId != null) {
                    notificationService.sendNotification(rmId, title, message, "EXPORT_BILL");
                }
            }
        } catch (Exception e) {
            logger.error("Failed to send export bill notification for bill='{}': {}", bill.getBillNumber(), e.getMessage(), e);
        }
    }

    private void notifyOverdue(ExportBill bill) {
        String title = "Export Bill Overdue — " + bill.getBillNumber();
        String message = "Export Bill " + bill.getBillNumber() + " (Amount: " + bill.getAmount() + " "
                + bill.getCurrency() + ") matured on " + bill.getMaturityDate() + " and is now OVERDUE.";
        try {
            if (bill.getClient() != null) {
                notificationService.sendNotification(bill.getClient().getId(), title, message, "EXPORT_BILL");
                Long rmId = bill.getClient().getRelationshipManagerId();
                if (rmId != null) {
                    notificationService.sendNotification(rmId, title, message, "EXPORT_BILL");
                }
            }
        } catch (Exception e) {
            logger.error("Failed to send overdue notification for bill='{}': {}", bill.getBillNumber(), e.getMessage(), e);
        }
    }

    // ─── State Machine Helpers ────────────────────────────────────────────────

    private void validateBillTransition(ExportBillStatus from, ExportBillStatus to, String billNumber, String username) {
        if (from == to) {
            return;
        }
        Set<ExportBillStatus> allowed = allowedBillTransitions(from);
        if (!allowed.contains(to)) {
            logger.warn("Invalid Export Bill status transition '{}' -> '{}' for bill='{}', user='{}'",
                    from, to, billNumber, username);
            throw new InvalidStatusTransitionException(
                    "Invalid Export Bill status transition: " + from + " -> " + to);
        }
    }

    private Set<ExportBillStatus> allowedBillTransitions(ExportBillStatus from) {
        switch (from) {
            case INITIATED:
                return EnumSet.of(ExportBillStatus.DOCUMENTS_SENT, ExportBillStatus.LODGED,
                        ExportBillStatus.SENT_FOR_COLLECTION, ExportBillStatus.ACCEPTED,
                        ExportBillStatus.OVERDUE, ExportBillStatus.DISHONOURED, ExportBillStatus.RETURNED);
            case DOCUMENTS_SENT:
            case LODGED:
            case SENT_FOR_COLLECTION:
            case ACCEPTED:
                return EnumSet.of(ExportBillStatus.DOCUMENTS_SENT, ExportBillStatus.LODGED,
                        ExportBillStatus.SENT_FOR_COLLECTION, ExportBillStatus.ACCEPTED,
                        ExportBillStatus.PAID, ExportBillStatus.PARTIALLY_PAID,
                        ExportBillStatus.OVERDUE, ExportBillStatus.DISHONOURED, ExportBillStatus.RETURNED);
            case PARTIALLY_PAID:
                return EnumSet.of(ExportBillStatus.PAID, ExportBillStatus.PARTIALLY_PAID,
                        ExportBillStatus.OVERDUE, ExportBillStatus.DISHONOURED, ExportBillStatus.RETURNED);
            case OVERDUE:
                return EnumSet.of(ExportBillStatus.PAID, ExportBillStatus.PARTIALLY_PAID,
                        ExportBillStatus.DISHONOURED, ExportBillStatus.RETURNED);
            case PAID:
            case DISHONOURED:
            case RETURNED:
            default:
                return EnumSet.noneOf(ExportBillStatus.class);
        }
    }

    private void validateInstructionTransition(CollectionInstructionStatus from, CollectionInstructionStatus to,
                                               String instructionRef, String username) {
        if (from == to) {
            return;
        }
        Set<CollectionInstructionStatus> allowed = allowedInstructionTransitions(from);
        if (!allowed.contains(to)) {
            logger.warn("Invalid Collection Instruction status transition '{}' -> '{}' for instruction='{}', user='{}'",
                    from, to, instructionRef, username);
            throw new InvalidStatusTransitionException(
                    "Invalid Collection Instruction status transition: " + from + " -> " + to);
        }
    }

    private Set<CollectionInstructionStatus> allowedInstructionTransitions(CollectionInstructionStatus from) {
        switch (from) {
            case PENDING:
                return EnumSet.of(CollectionInstructionStatus.SENT, CollectionInstructionStatus.PROCESSING,
                        CollectionInstructionStatus.DISPUTED);
            case PROCESSING:
                return EnumSet.of(CollectionInstructionStatus.SENT, CollectionInstructionStatus.DISPUTED);
            case SENT:
                return EnumSet.of(CollectionInstructionStatus.ACKNOWLEDGED_BY_BANK,
                        CollectionInstructionStatus.DISPUTED, CollectionInstructionStatus.RETURNED);
            case ACKNOWLEDGED_BY_BANK:
                return EnumSet.of(CollectionInstructionStatus.SETTLED, CollectionInstructionStatus.COLLECTED,
                        CollectionInstructionStatus.DISPUTED, CollectionInstructionStatus.RETURNED);
            case COLLECTED:
                return EnumSet.of(CollectionInstructionStatus.SETTLED);
            case DISPUTED:
                return EnumSet.of(CollectionInstructionStatus.SETTLED, CollectionInstructionStatus.RETURNED);
            case SETTLED:
            case RETURNED:
            default:
                return EnumSet.noneOf(CollectionInstructionStatus.class);
        }
    }
}
