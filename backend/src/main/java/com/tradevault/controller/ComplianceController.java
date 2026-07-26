package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.ComplianceCase;
import com.tradevault.entity.SanctionsScreening;
import com.tradevault.service.SanctionsScreeningService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/compliance")
@PreAuthorize("hasAnyRole('COMPLIANCE', 'ADMIN')")
public class ComplianceController {

    private static final Logger logger = LoggerFactory.getLogger(ComplianceController.class);

    private final SanctionsScreeningService sanctionsScreeningService;

    public ComplianceController(SanctionsScreeningService sanctionsScreeningService) {
        this.sanctionsScreeningService = sanctionsScreeningService;
    }

    @GetMapping("/screenings")
    public ResponseEntity<ApiResponse<List<SanctionsScreening>>> getAllScreenings(Principal principal) {
        logger.debug("GetAllScreenings requested by username='{}'", principal != null ? principal.getName() : "unknown");
        List<SanctionsScreening> screenings = sanctionsScreeningService.getAllScreenings();
        logger.info("Retrieved {} sanctions screenings", screenings.size());
        return ResponseEntity.ok(ApiResponse.success("Sanctions Screenings retrieved", screenings));
    }

    /** GET /compliance/screenings/paged?page=0&size=10 — paginated screening history (newest first) */
    @GetMapping("/screenings/paged")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getScreeningsPaged(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Principal principal) {
        int safePage = Math.max(0, page);
        int safeSize = size < 1 ? 10 : Math.min(size, 100);
        logger.debug("GetScreeningsPaged page={}, size={} by username='{}'", safePage, safeSize,
                principal != null ? principal.getName() : "unknown");
        Pageable pageable = PageRequest.of(safePage, safeSize);
        Page<SanctionsScreening> result = sanctionsScreeningService.getScreenings(pageable);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("content", result.getContent());
        body.put("page", result.getNumber());
        body.put("size", result.getSize());
        body.put("totalElements", result.getTotalElements());
        body.put("totalPages", result.getTotalPages());
        body.put("first", result.isFirst());
        body.put("last", result.isLast());
        return ResponseEntity.ok(ApiResponse.success("Sanctions Screenings page retrieved", body));
    }

    @GetMapping("/cases")
    public ResponseEntity<ApiResponse<List<ComplianceCase>>> getAllCases(Principal principal) {
        logger.debug("GetAllCases requested by username='{}'", principal != null ? principal.getName() : "unknown");
        List<ComplianceCase> cases = sanctionsScreeningService.getAllCases();
        logger.info("Retrieved {} compliance cases", cases.size());
        return ResponseEntity.ok(ApiResponse.success("Compliance Cases retrieved", cases));
    }

    @PutMapping("/cases/{caseId}/resolve")
    public ResponseEntity<ApiResponse<ComplianceCase>> resolveCase(
            @PathVariable Long caseId,
            @RequestBody Map<String, String> payload,
            Principal principal) {
        // Accept decision, status, or action keys from payload
        String decision = payload.get("decision");
        if (decision == null || decision.isBlank()) {
            decision = payload.get("status");
        }
        if (decision == null || decision.isBlank()) {
            decision = payload.get("action");
        }
        String notes = payload.get("notes");
        if (notes == null || notes.isBlank()) {
            notes = payload.get("remarks");
        }
        logger.info("Compliance case resolution: caseId={}, decision='{}', resolver='{}'", caseId, decision, principal != null ? principal.getName() : "unknown");
        ComplianceCase resolved = sanctionsScreeningService.resolveCase(caseId, decision, notes, principal != null ? principal.getName() : "unknown");
        logger.info("Compliance case resolved: caseId={}, decision='{}', resolver='{}'", caseId, decision, principal.getName());
        return ResponseEntity.ok(ApiResponse.success("Compliance case resolved: " + decision, resolved));
    }
}
