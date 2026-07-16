package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.CorporateClient;
import com.tradevault.entity.CreditFacility;
import com.tradevault.entity.User;
import com.tradevault.entity.enums.UserStatus;
import com.tradevault.exception.BadRequestException;
import com.tradevault.exception.ResourceNotFoundException;
import com.tradevault.repository.BankGuaranteeRepository;
import com.tradevault.repository.CollectionInstructionRepository;
import com.tradevault.repository.CorporateClientRepository;
import com.tradevault.repository.CreditFacilityRepository;
import com.tradevault.repository.ExportBillRepository;
import com.tradevault.repository.LetterOfCreditRepository;
import com.tradevault.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;
import com.tradevault.security.TradeSecurityService;

import java.security.Principal;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@RestController
@RequestMapping("/corporates")
@CrossOrigin(origins = "*")
public class CorporateController {

    private static final Logger logger = LoggerFactory.getLogger(CorporateController.class);

    private final CorporateClientRepository clientRepository;
    private final CreditFacilityRepository facilityRepository;
    private final UserRepository userRepository;
    private final LetterOfCreditRepository lcRepository;
    private final BankGuaranteeRepository bgRepository;
    private final ExportBillRepository exportBillRepository;
    private final CollectionInstructionRepository collectionInstructionRepository;
    private final TradeSecurityService tradeSecurityService;

    public CorporateController(
            CorporateClientRepository clientRepository,
            CreditFacilityRepository facilityRepository,
            UserRepository userRepository,
            LetterOfCreditRepository lcRepository,
            BankGuaranteeRepository bgRepository,
            ExportBillRepository exportBillRepository,
            CollectionInstructionRepository collectionInstructionRepository,
            TradeSecurityService tradeSecurityService) {
        this.clientRepository = clientRepository;
        this.facilityRepository = facilityRepository;
        this.userRepository = userRepository;
        this.lcRepository = lcRepository;
        this.bgRepository = bgRepository;
        this.exportBillRepository = exportBillRepository;
        this.collectionInstructionRepository = collectionInstructionRepository;
        this.tradeSecurityService = tradeSecurityService;
    }

    // ─── Auth helpers ─────────────────────────────────────────────────────────

    private User resolveUser(Principal principal) {
        return userRepository.findByUsername(principal.getName()).orElseThrow();
    }

    private void requireAdmin(Principal principal) {
        User u = resolveUser(principal);
        if (!"ADMIN".equals(u.getRole())) {
            logger.warn("Unauthorized admin action attempted by username='{}', role='{}'", u.getUsername(), u.getRole());
            throw new AccessDeniedException(
                    "Only administrators can perform this action");
        }
    }

    /**
     * Validates a proposed relationship-manager assignment: the id must reference an existing user
     * whose role is RELATIONSHIP_MANAGER and whose account has been approved by an admin (status ACTIVE).
     * Pending/suspended/inactive RMs, or users of any other role, are rejected.
     */
    private void validateRelationshipManager(Long rmId) {
        if (rmId == null) {
            return; // no assignment / explicit unassign handled by caller
        }
        User rm = userRepository.findById(rmId).orElseThrow(() ->
                new BadRequestException("Selected relationship manager does not exist."));
        if (!"RELATIONSHIP_MANAGER".equals(rm.getRole())) {
            throw new BadRequestException("Selected user is not a Relationship Manager.");
        }
        if (rm.getStatus() != UserStatus.ACTIVE) {
            throw new BadRequestException(
                    "Relationship Manager '" + rm.getUsername() + "' has not been approved by an administrator "
                            + "(current status: " + rm.getStatus() + ") and cannot be assigned.");
        }
    }

    // ─── Corporate Client CRUD ────────────────────────────────────────────────

    /** GET /corporates — list all clients (admin) or own client (client role) */
    @GetMapping
    public ResponseEntity<ApiResponse<List<CorporateClient>>> getAllClients(Principal principal) {
        User user = resolveUser(principal);
        logger.debug("GetAllClients requested by username='{}', role='{}'", user.getUsername(), user.getRole());
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                logger.debug("CLIENT user='{}' has no corporate client linked", user.getUsername());
                return ResponseEntity.ok(ApiResponse.success("Corporate clients fetched", Collections.emptyList()));
            }
            logger.debug("Returning own corporate client for user='{}'", user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Corporate clients fetched", List.of(user.getCorporateClient())));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            List<CorporateClient> rms = clientRepository.findByRelationshipManagerId(user.getId());
            logger.info("Relationship Manager user='{}' retrieved {} corporate clients", user.getUsername(), rms.size());
            return ResponseEntity.ok(ApiResponse.success("Corporate clients fetched", rms));
        }
        List<CorporateClient> all = clientRepository.findAll();
        logger.info("Admin/staff user='{}' retrieved all {} corporate clients", user.getUsername(), all.size());
        return ResponseEntity.ok(ApiResponse.success("Corporate clients fetched", all));
    }

    /** GET /corporates/clients — legacy alias */
    @GetMapping("/clients")
    public ResponseEntity<ApiResponse<List<CorporateClient>>> getAllClientsLegacy(Principal principal) {
        return getAllClients(principal);
    }

    /** GET /corporates/{id} — single client detail (admin or own) */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CorporateClient>> getClientById(
            @PathVariable Long id, Principal principal) {
        logger.debug("GetClientById id={} requested by username='{}'", id, principal.getName());
        tradeSecurityService.checkClientAccess(id, principal);
        CorporateClient client = clientRepository.findById(id).orElseThrow();
        logger.debug("Corporate client found: clientId={}, company='{}'", id, client.getCompanyName());
        return ResponseEntity.ok(ApiResponse.success("Corporate client details", client));
    }

    /** POST /corporates — create corporate client (ADMIN only) */
    @PostMapping
    public ResponseEntity<ApiResponse<CorporateClient>> createClient(
            @RequestBody CorporateClient client, Principal principal) {
        requireAdmin(principal);
        validateRelationshipManager(client.getRelationshipManagerId());
        logger.info("Creating corporate client: companyName='{}', by admin='{}'", client.getCompanyName(), principal.getName());
        CorporateClient saved = clientRepository.save(client);
        logger.info("Corporate client created successfully: clientId={}, companyName='{}'", saved.getId(), saved.getCompanyName());
        return ResponseEntity.ok(ApiResponse.success("Corporate client created", saved));
    }

    /** POST /corporates/clients — legacy alias for create */
    @PostMapping("/clients")
    public ResponseEntity<ApiResponse<CorporateClient>> createClientLegacy(
            @RequestBody CorporateClient client, Principal principal) {
        return createClient(client, principal);
    }

    /** PUT /corporates/{id} — update corporate client fields (ADMIN only) */
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CorporateClient>> updateClient(
            @PathVariable Long id, @RequestBody CorporateClient patch, Principal principal) {
        requireAdmin(principal);
        logger.info("Updating corporate client id={} by admin='{}'", id, principal.getName());
        CorporateClient existing = clientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Corporate client not found: " + id));
        if (patch.getCompanyName() != null) existing.setCompanyName(patch.getCompanyName());
        if (patch.getCountry() != null) existing.setCountry(patch.getCountry());
        if (patch.getTaxId() != null) existing.setTaxId(patch.getTaxId());
        if (patch.getCreditLimit() != null) existing.setCreditLimit(patch.getCreditLimit());
        if (patch.getRegistrationNumber() != null) existing.setRegistrationNumber(patch.getRegistrationNumber());
        if (patch.getIndustry() != null) existing.setIndustry(patch.getIndustry());
        if (patch.getKycStatus() != null) existing.setKycStatus(patch.getKycStatus());
        if (patch.getStatus() != null) {
            logger.info("Corporate client status change: clientId={}, from='{}' to='{}'", id, existing.getStatus(), patch.getStatus());
            existing.setStatus(patch.getStatus());
        }
        // Only touch the RM assignment when the caller actually supplies one, and validate it first.
        // (Previously this was set unconditionally, silently wiping the RM on any partial update.)
        if (patch.getRelationshipManagerId() != null) {
            validateRelationshipManager(patch.getRelationshipManagerId());
            existing.setRelationshipManagerId(patch.getRelationshipManagerId());
        }
        CorporateClient updated = clientRepository.save(existing);
        logger.info("Corporate client updated: clientId={}, company='{}'", id, updated.getCompanyName());
        return ResponseEntity.ok(ApiResponse.success("Corporate client updated", updated));
    }

    /** DELETE /corporates/{id} — delete a corporate client (ADMIN only), blocked if dependencies exist */
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteClient(@PathVariable Long id, Principal principal) {
        requireAdmin(principal);
        CorporateClient existing = clientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Corporate client not found: " + id));

        // Guard against orphaning child records: report exactly what blocks the deletion.
        List<String> blockers = new ArrayList<>();
        long facilities = facilityRepository.countByClientId(id);
        long lcs = lcRepository.countByClientId(id);
        long bgs = bgRepository.countByClientId(id);
        long bills = exportBillRepository.countByClientId(id);
        long collections = collectionInstructionRepository.countByClientId(id);
        long linkedUsers = userRepository.countByCorporateClientId(id);
        if (facilities > 0) blockers.add(facilities + " credit facilit" + (facilities == 1 ? "y" : "ies"));
        if (lcs > 0) blockers.add(lcs + " letter(s) of credit");
        if (bgs > 0) blockers.add(bgs + " bank guarantee(s)");
        if (bills > 0) blockers.add(bills + " export bill(s)");
        if (collections > 0) blockers.add(collections + " collection instruction(s)");
        if (linkedUsers > 0) blockers.add(linkedUsers + " linked user account(s)");

        if (!blockers.isEmpty()) {
            String msg = "Cannot delete corporate client '" + existing.getCompanyName() + "': it still has "
                    + String.join(", ", blockers) + ". Remove or reassign these first.";
            logger.warn("Blocked corporate client deletion: clientId={}, blockers={}", id, blockers);
            throw new BadRequestException(msg);
        }

        clientRepository.delete(existing);
        logger.info("Corporate client deleted: clientId={}, company='{}', by admin='{}'", id,
                existing.getCompanyName(), principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Corporate client deleted", null));
    }

    // ─── Credit Facility CRUD ─────────────────────────────────────────────────

    /** GET /corporates/facilities — list facilities (admin: all; client: own) */
    @GetMapping("/facilities")
    public ResponseEntity<ApiResponse<List<CreditFacility>>> getAllFacilities(Principal principal) {
        User user = resolveUser(principal);
        logger.debug("GetAllFacilities requested by username='{}', role='{}'", user.getUsername(), user.getRole());
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Credit facilities fetched", Collections.emptyList()));
            }
            List<CreditFacility> clientFacilities = facilityRepository.findByClientId(user.getCorporateClient().getId());
            logger.debug("Returning {} facilities for client user='{}'", clientFacilities.size(), user.getUsername());
            return ResponseEntity.ok(ApiResponse.success("Credit facilities fetched", clientFacilities));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            List<CreditFacility> rmFacilities = facilityRepository.findByClientRelationshipManagerId(user.getId());
            logger.info("Relationship Manager user='{}' retrieved {} credit facilities", user.getUsername(), rmFacilities.size());
            return ResponseEntity.ok(ApiResponse.success("Credit facilities fetched", rmFacilities));
        }
        List<CreditFacility> all = facilityRepository.findAll();
        logger.info("Admin/staff user='{}' retrieved all {} credit facilities", user.getUsername(), all.size());
        return ResponseEntity.ok(ApiResponse.success("Credit facilities fetched", all));
    }

    /** GET /corporates/{clientId}/facilities — list facilities for one client */
    @GetMapping("/{clientId}/facilities")
    public ResponseEntity<ApiResponse<List<CreditFacility>>> getFacilitiesByClient(
            @PathVariable Long clientId, Principal principal) {
        logger.debug("GetFacilitiesByClient clientId={} requested by username='{}'", clientId, principal.getName());
        tradeSecurityService.checkClientAccess(clientId, principal);
        List<CreditFacility> facilities = facilityRepository.findByClientId(clientId);
        logger.info("Retrieved {} facilities for clientId={}", facilities.size(), clientId);
        return ResponseEntity.ok(ApiResponse.success("Credit facilities fetched for client", facilities));
    }

    /** GET /corporates/facilities/client/{clientId} — legacy alias */
    @GetMapping("/facilities/client/{clientId}")
    public ResponseEntity<ApiResponse<List<CreditFacility>>> getFacilitiesByClientLegacy(
            @PathVariable Long clientId, Principal principal) {
        return getFacilitiesByClient(clientId, principal);
    }

    /** POST /corporates/facilities?clientId= — create facility (ADMIN only) */
    @PostMapping("/facilities")
    public ResponseEntity<ApiResponse<CreditFacility>> createFacility(
            @RequestBody CreditFacility facility,
            @RequestParam Long clientId,
            Principal principal) {
        requireAdmin(principal);
        logger.info("Creating credit facility for clientId={}, type='{}', limit={}, by admin='{}'",
                clientId, facility.getFacilityType(), facility.getLimitAmount(), principal.getName());
        CorporateClient client = clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException("Corporate client not found: " + clientId));
        facility.setClient(client);
        if (facility.getUtilizedAmount() == null) facility.setUtilizedAmount(BigDecimal.ZERO);
        CreditFacility saved = facilityRepository.save(facility);
        logger.info("Credit facility created: facilityId={}, type='{}', limit={}, clientId={}",
                saved.getId(), saved.getFacilityType(), saved.getLimitAmount(), clientId);
        return ResponseEntity.ok(ApiResponse.success("Credit facility created", saved));
    }

    /** PUT /corporates/facilities/{id} — update facility fields (ADMIN only) */
    @PutMapping("/facilities/{id}")
    public ResponseEntity<ApiResponse<CreditFacility>> updateFacility(
            @PathVariable Long id, @RequestBody CreditFacility patch, Principal principal) {
        requireAdmin(principal);
        logger.info("Updating credit facility id={} by admin='{}'", id, principal.getName());
        CreditFacility existing = facilityRepository.findById(id).orElseThrow();
        if (patch.getFacilityType() != null) existing.setFacilityType(patch.getFacilityType());
        if (patch.getLimitAmount() != null) {
            logger.info("Facility limit change: facilityId={}, from={} to={}", id, existing.getLimitAmount(), patch.getLimitAmount());
            existing.setLimitAmount(patch.getLimitAmount());
        }
        if (patch.getCurrency() != null) existing.setCurrency(patch.getCurrency());
        if (patch.getExpiryDate() != null) existing.setExpiryDate(patch.getExpiryDate());
        if (patch.getStatus() != null) {
            logger.info("Facility status change: facilityId={}, from='{}' to='{}'", id, existing.getStatus(), patch.getStatus());
            existing.setStatus(patch.getStatus());
        }
        CreditFacility updated = facilityRepository.save(existing);
        logger.info("Credit facility updated: facilityId={}, type='{}'", id, updated.getFacilityType());
        return ResponseEntity.ok(ApiResponse.success("Credit facility updated", updated));
    }

    /** DELETE /corporates/facilities/{id} — delete a facility (ADMIN only), blocked if instruments use it */
    @DeleteMapping("/facilities/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteFacility(@PathVariable Long id, Principal principal) {
        requireAdmin(principal);
        CreditFacility existing = facilityRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Credit facility not found: " + id));

        List<String> blockers = new ArrayList<>();
        long lcs = lcRepository.countByCreditFacilityId(id);
        long bgs = bgRepository.countByCreditFacilityId(id);
        if (lcs > 0) blockers.add(lcs + " letter(s) of credit");
        if (bgs > 0) blockers.add(bgs + " bank guarantee(s)");

        if (!blockers.isEmpty()) {
            String msg = "Cannot delete this credit facility: it is still used by " + String.join(", ", blockers)
                    + ". Close or reassign those instruments first.";
            logger.warn("Blocked credit facility deletion: facilityId={}, blockers={}", id, blockers);
            throw new BadRequestException(msg);
        }

        facilityRepository.delete(existing);
        logger.info("Credit facility deleted: facilityId={}, by admin='{}'", id, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Credit facility deleted", null));
    }
}
