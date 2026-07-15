package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.User;
import com.tradevault.repository.UserRepository;
import com.tradevault.service.TradeAnalyticsService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.Map;

@RestController
@RequestMapping("/analytics")
@CrossOrigin(origins = "*")
@PreAuthorize("hasAnyRole('CLIENT','RELATIONSHIP_MANAGER','TREASURY','OPERATIONS','COMPLIANCE','ADMIN')")
public class TradeAnalyticsController {

    private final TradeAnalyticsService analyticsService;
    private final UserRepository userRepository;

    public TradeAnalyticsController(
            TradeAnalyticsService analyticsService,
            UserRepository userRepository) {
        this.analyticsService = analyticsService;
        this.userRepository = userRepository;
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAnalyticsSummary(
            Principal principal,
            @RequestParam(required = false) Long clientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo) {
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Analytics summary retrieved", Collections.emptyMap()));
            }
            return ResponseEntity.ok(ApiResponse.success("Analytics summary retrieved",
                    analyticsService.getAnalyticsSummaryForClient(user.getCorporateClient().getId(), dateFrom, dateTo)));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            return ResponseEntity.ok(ApiResponse.success("Analytics summary retrieved",
                    analyticsService.getAnalyticsSummaryForRelationshipManager(user.getId(), dateFrom, dateTo)));
        }
        return ResponseEntity.ok(ApiResponse.success("Analytics summary retrieved",
                analyticsService.getAnalyticsSummary(clientId, dateFrom, dateTo)));
    }

    @GetMapping("/details")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAnalyticsDetails(
            Principal principal,
            @RequestParam(required = false) Long clientId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo) {
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        if ("CLIENT".equals(user.getRole())) {
            if (user.getCorporateClient() == null) {
                return ResponseEntity.ok(ApiResponse.success("Analytics details retrieved", Collections.emptyMap()));
            }
            return ResponseEntity.ok(ApiResponse.success("Analytics details retrieved",
                    analyticsService.getAnalyticsDetailsForClient(user.getCorporateClient().getId(), dateFrom, dateTo)));
        } else if ("RELATIONSHIP_MANAGER".equals(user.getRole())) {
            return ResponseEntity.ok(ApiResponse.success("Analytics details retrieved",
                    analyticsService.getAnalyticsDetailsForRelationshipManager(user.getId(), dateFrom, dateTo)));
        }
        return ResponseEntity.ok(ApiResponse.success("Analytics details retrieved",
                analyticsService.getAnalyticsDetails(clientId, dateFrom, dateTo)));
    }
}
