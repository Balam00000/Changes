package com.tradevault.service;

import java.time.LocalDate;
import java.util.Map;

public interface TradeAnalyticsService {
    Map<String, Object> getAnalyticsSummary();
    Map<String, Object> getAnalyticsSummaryForClient(Long clientId);
    Map<String, Object> getAnalyticsSummaryForRelationshipManager(Long rmId);

    // ─── Date-range / client filtered variants (ANLYT-001) ────────────────────
    Map<String, Object> getAnalyticsSummary(Long clientId, LocalDate dateFrom, LocalDate dateTo);
    Map<String, Object> getAnalyticsSummaryForClient(Long clientId, LocalDate dateFrom, LocalDate dateTo);
    Map<String, Object> getAnalyticsSummaryForRelationshipManager(Long rmId, LocalDate dateFrom, LocalDate dateTo);

    // ─── Detailed analytics (per-instrument breakdown) ────────────────────────
    Map<String, Object> getAnalyticsDetails(Long clientId, LocalDate dateFrom, LocalDate dateTo);
    Map<String, Object> getAnalyticsDetailsForClient(Long clientId, LocalDate dateFrom, LocalDate dateTo);
    Map<String, Object> getAnalyticsDetailsForRelationshipManager(Long rmId, LocalDate dateFrom, LocalDate dateTo);
}
