package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.TradeReport;
import com.tradevault.entity.enums.ReportScope;
import com.tradevault.service.TradeReportService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/reports")
@PreAuthorize("hasAnyRole('ADMIN', 'TREASURY', 'OPERATIONS')")
public class TradeReportController {

    private static final Logger logger = LoggerFactory.getLogger(TradeReportController.class);

    private final TradeReportService tradeReportService;

    public TradeReportController(TradeReportService tradeReportService) {
        this.tradeReportService = tradeReportService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<TradeReport>>> getAllReports() {
        logger.info("Request received to fetch all trade reports");
        List<TradeReport> reports = tradeReportService.getAllReports();
        return ResponseEntity.ok(ApiResponse.success("Reports fetched successfully", reports));
    }

    @GetMapping("/{reportId}")
    public ResponseEntity<ApiResponse<TradeReport>> getReportById(@PathVariable Long reportId) {
        logger.info("Request received to fetch trade report by id: {}", reportId);
        TradeReport report = tradeReportService.getReportById(reportId);
        return ResponseEntity.ok(ApiResponse.success("Report fetched successfully", report));
    }

    @GetMapping("/{reportId}/export")
    public ResponseEntity<byte[]> exportReport(@PathVariable Long reportId,
                                               @RequestParam(defaultValue = "CSV") String format) {
        logger.info("Request received to export trade report id={} as format={}", reportId, format);
        byte[] body = tradeReportService.exportReport(reportId, format);

        String fmt = format.trim().toUpperCase();
        String contentType;
        String extension;
        switch (fmt) {
            case "EXCEL":
                // No Excel library on the classpath — serve CSV bytes as an Excel-openable file.
                contentType = "application/vnd.ms-excel";
                extension = "xls";
                break;
            case "PDF":
                // No PDF library on the classpath — documented CSV fallback.
                contentType = MediaType.TEXT_PLAIN_VALUE;
                extension = "csv";
                break;
            case "CSV":
            default:
                contentType = "text/csv";
                extension = "csv";
                break;
        }

        String filename = "trade-report-" + reportId + "." + extension;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, contentType)
                .body(body);
    }

    @GetMapping("/scope/{scope}")
    public ResponseEntity<ApiResponse<List<TradeReport>>> getReportsByScope(@PathVariable String scope) {
        logger.info("Request received to fetch trade reports for scope: {}", scope);
        try {
            ReportScope reportScope = ReportScope.valueOf(scope.toUpperCase());
            List<TradeReport> reports = tradeReportService.getReportsByScope(reportScope);
            return ResponseEntity.ok(ApiResponse.success("Reports fetched successfully", reports));
        } catch (IllegalArgumentException e) {
            logger.warn("Invalid report scope requested: {}", scope);
            return ResponseEntity.badRequest().body(ApiResponse.error("Invalid report scope. Must be CLIENT, PRODUCT, BRANCH, PERIOD, COMPLIANCE, or OVERDUE"));
        }
    }

    @PostMapping("/generate")
    public ResponseEntity<ApiResponse<TradeReport>> generateReport(
            @RequestParam String scope,
            @RequestParam(required = false) Long clientId) {
        logger.info("Request received to generate a new trade report for scope: {}, clientId: {}", scope, clientId);
        try {
            ReportScope reportScope = ReportScope.valueOf(scope.toUpperCase());
            TradeReport report = tradeReportService.generateReport(reportScope, clientId);
            return ResponseEntity.ok(ApiResponse.success("Report generated successfully", report));
        } catch (IllegalArgumentException e) {
            logger.warn("Failed to generate report: invalid scope={}", scope);
            return ResponseEntity.badRequest().body(ApiResponse.error("Invalid report scope. Must be CLIENT, PRODUCT, BRANCH, PERIOD, COMPLIANCE, or OVERDUE"));
        }
    }
}
