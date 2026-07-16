package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.BGClaim;
import com.tradevault.entity.BankGuarantee;
import com.tradevault.entity.User;
import com.tradevault.service.BankGuaranteeService;
import com.tradevault.security.TradeSecurityService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.tradevault.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import com.tradevault.entity.enums.BankGuaranteeStatus;
import org.springframework.web.bind.annotation.*;
import java.util.Collections;

import java.math.BigDecimal;
import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/bgs")
@CrossOrigin(origins = "*")
public class BankGuaranteeController {

    private static final Logger logger = LoggerFactory.getLogger(BankGuaranteeController.class);

    private final BankGuaranteeService bgService;
    private final UserRepository userRepository;
    private final TradeSecurityService tradeSecurityService;

    public BankGuaranteeController(
            BankGuaranteeService bgService,
            UserRepository userRepository,
            TradeSecurityService tradeSecurityService) {
        this.bgService = bgService;
        this.userRepository = userRepository;
        this.tradeSecurityService = tradeSecurityService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<BankGuarantee>>> getAllBGs(Principal principal) {
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        logger.debug("GetAllBGs requested by username='{}', role='{}'", user.getUsername(), user.getRole());
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Bank Guarantees fetched successfully", Collections.emptyList()));
            }
            List<BankGuarantee> bgs = bgService.getBGsByClientId(user.getCorporateClient().getId());
            logger.info("Returned {} BGs for CLIENT user='{}'", bgs.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Bank Guarantees fetched successfully", bgs));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            List<BankGuarantee> bgs = bgService.getBGsByRelationshipManagerId(user.getId());
            logger.info("Returned {} BGs for RM user='{}'", bgs.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Bank Guarantees fetched successfully", bgs));
        }
        List<BankGuarantee> bgs = bgService.getAllBGs();
        logger.info("Returned all {} BGs for staff user='{}'", bgs.size(), user.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantees fetched successfully", bgs));
    }

    @GetMapping("/client/{clientId}")
    public ResponseEntity<ApiResponse<List<BankGuarantee>>> getBGsByClientId(@PathVariable Long clientId, Principal principal) {
        logger.debug("GetBGsByClientId clientId={} requested by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        List<BankGuarantee> bgs = bgService.getBGsByClientId(clientId);
        logger.info("Retrieved {} BGs for clientId={}", bgs.size(), clientId);
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantees for client fetched", bgs));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<BankGuarantee>> getBGById(@PathVariable Long id, Principal principal) {
        logger.debug("GetBGById id={} requested by username='{}'", id, principal.getName());
        BankGuarantee bg = bgService.getBGById(id);
        tradeSecurityService.checkBgAccess(bg, principal);
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantee details", bg));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CLIENT', 'RELATIONSHIP_MANAGER')")
    public ResponseEntity<ApiResponse<BankGuarantee>> createBG(
            @RequestBody BankGuarantee bg,
            @RequestParam Long clientId,
            @RequestParam Long facilityId,
            Principal principal) {
        logger.info("BG create request: clientId={}, facilityId={}, by username='{}'", clientId, facilityId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        BankGuarantee created = bgService.createBG(bg, clientId, facilityId, principal.getName());
        logger.info("BG created: bgNumber='{}', by username='{}'", created.getBgNumber(), principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantee draft created successfully", created));
    }

    @PutMapping("/{id}/submit")
    @PreAuthorize("hasAnyRole('CLIENT')")
    public ResponseEntity<ApiResponse<BankGuarantee>> submitForApproval(
            @PathVariable Long id, Principal principal) {
        logger.info("BG submit for approval: bgId={}, by username='{}'", id, principal.getName());
        BankGuarantee bg = bgService.getBGById(id);
        tradeSecurityService.checkBgAccess(bg, principal);
        BankGuarantee submitted = bgService.submitForApproval(id, principal.getName());
        logger.info("BG submitted for approval: bgNumber='{}', by username='{}'", submitted.getBgNumber(), principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantee submitted for Operations approval", submitted));
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'RELATIONSHIP_MANAGER', 'TREASURY', 'ADMIN')")
    public ResponseEntity<ApiResponse<BankGuarantee>> updateStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        String status = payload.get("status");
        logger.info("BG status update: bgId={}, targetStatus='{}', by username='{}'", id, status, principal.getName());
        BankGuarantee bg = bgService.getBGById(id);
        tradeSecurityService.checkBgAccess(bg, principal);
        BankGuaranteeStatus statusEnum = BankGuaranteeStatus.valueOf(status.toUpperCase());
        BankGuarantee updated = bgService.updateStatus(id, statusEnum, principal.getName());
        logger.info("BG status updated to '{}': bgNumber='{}'", status, updated.getBgNumber());
        return ResponseEntity.ok(ApiResponse.success("Bank Guarantee status updated to: " + status, updated));
    }

    @GetMapping("/{id}/claims")
    public ResponseEntity<ApiResponse<List<BGClaim>>> getClaims(@PathVariable Long id, Principal principal) {
        logger.debug("GetClaims for bgId={} requested by username='{}'", id, principal.getName());
        BankGuarantee bg = bgService.getBGById(id);
        tradeSecurityService.checkBgAccess(bg, principal);
        List<BGClaim> claims = bgService.getClaims(id);
        logger.info("Retrieved {} claims for bgId={}", claims.size(), id);
        return ResponseEntity.ok(ApiResponse.success("BG Claims fetched", claims));
    }

    /** Step 1: the client uploads claim documents. Creates a claim in DOCUMENTS_SUBMITTED state. */
    @PostMapping("/{id}/claims")
    @PreAuthorize("hasRole('CLIENT')")
    public ResponseEntity<ApiResponse<BGClaim>> fileClaim(
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            Principal principal) {
        BankGuarantee bg = bgService.getBGById(id);
        tradeSecurityService.checkBgAccess(bg, principal);
        BigDecimal amount = new BigDecimal(payload.get("amount").toString());
        String details = payload.get("paymentDetails").toString();
        logger.info("Submitting BG claim documents: bgId={}, claimAmount={}, by username='{}'", id, amount, principal.getName());
        BGClaim claim = bgService.fileClaim(id, amount, details, principal.getName());
        logger.info("BG claim documents submitted: claimRef='{}', bgNumber='{}'", claim.getClaimRef(), bg.getBgNumber());
        return ResponseEntity.ok(ApiResponse.success("Claim documents submitted. Awaiting review before you can submit the claim.", claim));
    }

    /** Step 2: an RM or Admin reviews the documents and enables the client's Claim (submit) action. */
    @PutMapping("/claims/{claimId}/enable")
    @PreAuthorize("hasAnyRole('RELATIONSHIP_MANAGER', 'OPERATIONS', 'ADMIN')")
    public ResponseEntity<ApiResponse<BGClaim>> enableClaim(
            @PathVariable Long claimId, Principal principal) {
        logger.info("Enabling BG claim: claimId={}, by username='{}'", claimId, principal.getName());
        BGClaim claim = bgService.enableClaim(claimId, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Claim enabled. The client can now submit it.", claim));
    }

    /** Step 3: the client submits the enabled claim, moving it into the approval workflow. */
    @PutMapping("/claims/{claimId}/submit")
    @PreAuthorize("hasRole('CLIENT')")
    public ResponseEntity<ApiResponse<BGClaim>> submitClaim(
            @PathVariable Long claimId, Principal principal) {
        logger.info("Submitting BG claim: claimId={}, by username='{}'", claimId, principal.getName());
        BGClaim claim = bgService.submitClaim(claimId, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Claim submitted for approval.", claim));
    }

    @PutMapping("/claims/{claimId}")
    @PreAuthorize("hasAnyRole('OPERATIONS', 'TREASURY', 'ADMIN')")
    public ResponseEntity<ApiResponse<BGClaim>> processClaim(
            @PathVariable Long claimId,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        String status = payload.get("status");
        logger.info("Processing BG claim: claimId={}, targetStatus='{}', by username='{}'", claimId, status, principal.getName());
        BGClaim processed = bgService.processClaim(claimId, status, principal.getName());
        logger.info("BG claim processed to status='{}': claimRef='{}'", status, processed.getClaimRef());
        return ResponseEntity.ok(ApiResponse.success("BG Claim processed successfully", processed));
    }
}
