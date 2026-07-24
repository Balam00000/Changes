package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.BillPayment;
import com.tradevault.entity.CollectionInstruction;
import com.tradevault.entity.ExportBill;
import com.tradevault.entity.ExportBillDocument;
import com.tradevault.entity.User;
import com.tradevault.service.ExportBillService;
import com.tradevault.service.ExportBillDocumentService;
import com.tradevault.security.TradeSecurityService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.tradevault.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import com.tradevault.entity.enums.ExportBillStatus;
import com.tradevault.entity.enums.CollectionInstructionStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping({"/bills", "/export-bills"})
@CrossOrigin(origins = "*")
public class ExportBillController {

    private static final Logger logger = LoggerFactory.getLogger(ExportBillController.class);

    private final ExportBillService billService;
    private final ExportBillDocumentService documentService;
    private final UserRepository userRepository;
    private final TradeSecurityService tradeSecurityService;

    public ExportBillController(
            ExportBillService billService,
            ExportBillDocumentService documentService,
            UserRepository userRepository,
            TradeSecurityService tradeSecurityService) {
        this.billService = billService;
        this.documentService = documentService;
        this.userRepository = userRepository;
        this.tradeSecurityService = tradeSecurityService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<ExportBill>>> getAllBills(Principal principal) {
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        logger.debug("GetAllBills requested by username='{}', role='{}'", user.getUsername(), user.getRole());
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Export Bills fetched successfully", Collections.emptyList()));
            }
            List<ExportBill> bills = billService.getBillsByClientId(user.getCorporateClient().getId());
            logger.info("Returned {} Export Bills for CLIENT user='{}'", bills.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Export Bills fetched successfully", bills));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            List<ExportBill> bills = billService.getBillsByRelationshipManagerId(user.getId());
            logger.info("Returned {} Export Bills for RM user='{}'", bills.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Export Bills fetched successfully", bills));
        }
        List<ExportBill> bills = billService.getAllBills();
        logger.info("Returned all {} Export Bills for staff user='{}'", bills.size(), user.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Export Bills fetched successfully", bills));
    }

    @GetMapping("/client/{clientId}")
    public ResponseEntity<ApiResponse<List<ExportBill>>> getBillsByClientId(@PathVariable Long clientId, Principal principal) {
        logger.debug("GetBillsByClientId clientId={} requested by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        List<ExportBill> bills = billService.getBillsByClientId(clientId);
        logger.info("Retrieved {} Export Bills for clientId={}", bills.size(), clientId);
        return ResponseEntity.ok(ApiResponse.success("Export Bills fetched", bills));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ExportBill>> getBillById(@PathVariable Long id, Principal principal) {
        logger.debug("GetBillById billId={} requested by username='{}'", id, principal.getName());
        ExportBill bill = billService.getBillById(id);
        return ResponseEntity.ok(ApiResponse.success("Export Bill fetched", bill));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CLIENT','OPERATIONS','RELATIONSHIP_MANAGER', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBill>> createBill(
            @RequestBody ExportBill bill,
            @RequestParam Long clientId,
            Principal principal) {
        logger.info("Export Bill create request: clientId={}, by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        ExportBill created = billService.createBill(bill, clientId, principal.getName());
        logger.info("Export Bill created: billNumber='{}', by username='{}'", created.getBillNumber(), principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Export Bill initiated successfully", created));
    }

    // ─── Documents Upload & List APIs ───────────────────────────────────────
    @PostMapping("/{id}/documents")
    @PreAuthorize("hasAnyRole('CLIENT', 'OPERATIONS', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBillDocument>> uploadDocument(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "documentType", required = false, defaultValue = "Export Supporting Document") String documentType,
            Principal principal) {
        logger.info("Upload document request for exportBillId={}, file='{}', by user='{}'", id, file.getOriginalFilename(), principal.getName());
        ExportBillDocument uploaded = documentService.uploadDocument(id, file, documentType, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Document uploaded successfully", uploaded));
    }

    @GetMapping("/{id}/documents")
    public ResponseEntity<ApiResponse<List<ExportBillDocument>>> getDocumentsForBill(@PathVariable Long id, Principal principal) {
        logger.debug("Get documents requested for exportBillId={} by user='{}'", id, principal.getName());
        List<ExportBillDocument> docs = documentService.getDocumentsByBillId(id);
        return ResponseEntity.ok(ApiResponse.success("Documents fetched successfully", docs));
    }

    // ─── Workflow Status APIs ────────────────────────────────────────────────
    @PutMapping("/{id}/issue-collection")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBill>> issueCollection(@PathVariable Long id, Principal principal) {
        logger.info("Issue collection for exportBillId={} by user='{}'", id, principal.getName());
        ExportBill updated = billService.issueCollection(id, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Document Collection issued", updated));
    }

    @PutMapping("/{id}/send-to-bank")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBill>> sendToBank(@PathVariable Long id, Principal principal) {
        logger.info("Send to Bank for exportBillId={} by user='{}'", id, principal.getName());
        ExportBill updated = billService.sendToBank(id, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Document Collection sent to bank", updated));
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'ADMIN')")
    public ResponseEntity<ApiResponse<ExportBill>> updateBillStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        String status = payload.get("status");
        String trackingStatus = payload.get("trackingStatus");
        logger.info("Export Bill status update: billId={}, targetStatus='{}', by username='{}'", id, status, principal.getName());
        ExportBillStatus statusEnum = ExportBillStatus.valueOf(status.toUpperCase());
        ExportBill updated = billService.updateBillStatus(id, statusEnum, trackingStatus, principal.getName());
        logger.info("Export Bill status updated to '{}': billNumber='{}'", status, updated.getBillNumber());
        return ResponseEntity.ok(ApiResponse.success("Export Bill status updated", updated));
    }

    // Payments & settlement (BILL-003)
    @PostMapping("/{id}/payments")
    @PreAuthorize("hasAnyRole('OPERATIONS','TREASURY','ADMIN')")
    public ResponseEntity<ApiResponse<BillPayment>> recordPayment(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        BigDecimal paymentAmount = new BigDecimal(payload.get("paymentAmount"));
        String dateStr = payload.get("paymentDate");
        LocalDate paymentDate = (dateStr != null && !dateStr.trim().isEmpty()) ? LocalDate.parse(dateStr) : LocalDate.now();
        String paymentReference = payload.get("paymentReference");
        logger.info("Bill payment request: billId={}, amount={}, by username='{}'", id, paymentAmount, principal.getName());
        BillPayment payment = billService.recordPayment(id, paymentAmount, paymentDate, paymentReference, principal.getName());
        logger.info("Bill payment recorded: billId={}, settlementType='{}'", id, payment.getSettlementType());
        return ResponseEntity.ok(ApiResponse.success("Payment recorded successfully", payment));
    }

    @GetMapping("/{id}/payments")
    public ResponseEntity<ApiResponse<List<BillPayment>>> getPayments(@PathVariable Long id, Principal principal) {
        logger.debug("GetPayments billId={} requested by username='{}'", id, principal.getName());
        List<BillPayment> payments = billService.getPaymentsByBillId(id);
        logger.info("Retrieved {} payments for billId={}", payments.size(), id);
        return ResponseEntity.ok(ApiResponse.success("Payments fetched", payments));
    }

    // Collection instructions
    @GetMapping("/collections")
    public ResponseEntity<ApiResponse<List<CollectionInstruction>>> getAllCollections(Principal principal) {
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        logger.debug("GetAllCollections requested by username='{}', role='{}'", user.getUsername(), user.getRole());
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Collection Instructions fetched", java.util.Collections.emptyList()));
            }
            List<CollectionInstruction> instructions = billService.getInstructionsByClientId(user.getCorporateClient().getId());
            logger.info("Returned {} Collection Instructions for CLIENT user='{}'", instructions.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Collection Instructions fetched", instructions));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            List<CollectionInstruction> instructions = billService.getInstructionsByRelationshipManagerId(user.getId());
            logger.info("Returned {} Collection Instructions for RM user='{}'", instructions.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Collection Instructions fetched", instructions));
        }
        List<CollectionInstruction> all = billService.getAllInstructions();
        logger.info("Returned all {} Collection Instructions for staff user='{}'", all.size(), user.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Collection Instructions fetched", all));
    }

    @GetMapping("/collections/client/{clientId}")
    public ResponseEntity<ApiResponse<List<CollectionInstruction>>> getCollectionsByClientId(@PathVariable Long clientId, Principal principal) {
        logger.debug("GetCollectionsByClientId clientId={} requested by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        List<CollectionInstruction> instructions = billService.getInstructionsByClientId(clientId);
        logger.info("Retrieved {} Collection Instructions for clientId={}", instructions.size(), clientId);
        return ResponseEntity.ok(ApiResponse.success("Collection Instructions fetched", instructions));
    }

    @PostMapping("/collections")
    public ResponseEntity<ApiResponse<CollectionInstruction>> createCollection(
            @RequestBody CollectionInstruction instruction,
            @RequestParam Long clientId,
            Principal principal) {
        logger.info("Collection Instruction create request: clientId={}, by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        CollectionInstruction created = billService.createInstruction(instruction, clientId, principal.getName());
        logger.info("Collection Instruction created: instructionRef='{}', by username='{}'", created.getInstructionRef(), principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Collection Instruction registered", created));
    }

    @PutMapping({"/collections/{id}", "/collections/{id}/status"})
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TRADE_OFFICER', 'ADMIN')")
    public ResponseEntity<ApiResponse<CollectionInstruction>> updateCollectionStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        String status = payload.get("status");
        logger.info("Collection Instruction status update: id={}, targetStatus='{}', by username='{}'", id, status, principal.getName());
        CollectionInstructionStatus statusEnum = CollectionInstructionStatus.valueOf(status.toUpperCase());
        CollectionInstruction updated = billService.updateInstructionStatus(id, statusEnum, principal.getName());
        logger.info("Collection Instruction status updated to '{}': instructionRef='{}'", status, updated.getInstructionRef());
        return ResponseEntity.ok(ApiResponse.success("Collection Instruction status updated", updated));
    }
}
