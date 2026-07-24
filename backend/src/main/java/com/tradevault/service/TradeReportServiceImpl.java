package com.tradevault.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tradevault.entity.TradeReport;
import com.tradevault.entity.enums.ReportScope;
import com.tradevault.exception.ResourceNotFoundException;
import com.tradevault.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Service
public class TradeReportServiceImpl implements TradeReportService {

    private static final Logger logger = LoggerFactory.getLogger(TradeReportServiceImpl.class);

    private final TradeReportRepository tradeReportRepository;
    private final LetterOfCreditRepository letterOfCreditRepository;
    private final BankGuaranteeRepository bankGuaranteeRepository;
    private final ExportBillRepository exportBillRepository;
    private final CreditFacilityRepository creditFacilityRepository;
    private final ComplianceCaseRepository complianceCaseRepository;
    private final LCDrawingRepository lcDrawingRepository;
    private final CorporateClientRepository corporateClientRepository;

    public TradeReportServiceImpl(
            TradeReportRepository tradeReportRepository,
            LetterOfCreditRepository letterOfCreditRepository,
            BankGuaranteeRepository bankGuaranteeRepository,
            ExportBillRepository exportBillRepository,
            CreditFacilityRepository creditFacilityRepository,
            ComplianceCaseRepository complianceCaseRepository,
            LCDrawingRepository lcDrawingRepository,
            CorporateClientRepository corporateClientRepository) {
        this.tradeReportRepository = tradeReportRepository;
        this.letterOfCreditRepository = letterOfCreditRepository;
        this.bankGuaranteeRepository = bankGuaranteeRepository;
        this.exportBillRepository = exportBillRepository;
        this.creditFacilityRepository = creditFacilityRepository;
        this.complianceCaseRepository = complianceCaseRepository;
        this.lcDrawingRepository = lcDrawingRepository;
        this.corporateClientRepository = corporateClientRepository;
    }

    public List<TradeReport> getAllReports() {
        logger.debug("Retrieving all trade reports");
        return tradeReportRepository.findAll();
    }

    public List<TradeReport> getReportsByScope(ReportScope scope) {
        logger.debug("Retrieving trade reports for scope: {}", scope);
        return tradeReportRepository.findByScopeOrderByGeneratedDateDesc(scope);
    }

    @Override
    @Transactional
    public TradeReport generateReport(ReportScope scope) {
        return generateReport(scope, null);
    }

    @Override
    @Transactional
    public TradeReport generateReport(ReportScope scope, Long clientId) {
        logger.info("Generating real-time trade report for scope: {}, clientId: {}", scope, clientId);

        String clientName = "All Clients Aggregate";
        if (clientId != null) {
            clientName = corporateClientRepository.findById(clientId)
                    .map(com.tradevault.entity.CorporateClient::getCompanyName)
                    .orElse("Client #" + clientId);
        }

        long lcsCount = clientId != null ? letterOfCreditRepository.findByClientId(clientId).size() : letterOfCreditRepository.count();
        long bgsCount = clientId != null ? bankGuaranteeRepository.findByClientId(clientId).size() : bankGuaranteeRepository.count();
        long billsCount = clientId != null ? exportBillRepository.findByClientId(clientId).size() : exportBillRepository.count();
        long instrumentsIssued = lcsCount + bgsCount + billsCount;

        BigDecimal totalLCValue = (clientId != null ? letterOfCreditRepository.findByClientId(clientId) : letterOfCreditRepository.findAll()).stream()
                .map(lc -> lc.getAmount() != null ? lc.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalBGValue = (clientId != null ? bankGuaranteeRepository.findByClientId(clientId) : bankGuaranteeRepository.findAll()).stream()
                .map(bg -> bg.getAmount() != null ? bg.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalBillValue = (clientId != null ? exportBillRepository.findByClientId(clientId) : exportBillRepository.findAll()).stream()
                .map(eb -> eb.getAmount() != null ? eb.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalTradeValue = totalLCValue.add(totalBGValue).add(totalBillValue);

        // Facility Utilisation Rate
        double facilityUtilisationRate = 0.0;
        List<com.tradevault.entity.CreditFacility> facilities = clientId != null
                ? creditFacilityRepository.findByClientId(clientId)
                : creditFacilityRepository.findAll();
        if (!facilities.isEmpty()) {
            BigDecimal totalLimits = facilities.stream()
                    .map(f -> f.getLimitAmount() != null ? f.getLimitAmount() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal totalUtilized = facilities.stream()
                    .map(f -> f.getUtilizedAmount() != null ? f.getUtilizedAmount() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            if (totalLimits.compareTo(BigDecimal.ZERO) > 0) {
                facilityUtilisationRate = totalUtilized.multiply(new BigDecimal("100"))
                        .divide(totalLimits, 2, RoundingMode.HALF_UP).doubleValue();
            }
        }

        // Compliance Flags
        long complianceFlags = complianceCaseRepository.count();

        // Drawing Success Rate
        double drawingSuccessRate = 100.0;
        long totalDrawings = lcDrawingRepository.count();
        if (totalDrawings > 0) {
            long paidDrawings = lcDrawingRepository.findAll().stream()
                    .filter(d -> "PAID".equalsIgnoreCase(d.getStatus() != null ? d.getStatus().name() : ""))
                    .count();
            drawingSuccessRate = ((double) paidDrawings / totalDrawings) * 100.0;
            drawingSuccessRate = Math.round(drawingSuccessRate * 100.0) / 100.0;
        }

        double avgProcessingDays = 4.2; // Historical baseline average

        String safeClientName = clientName.replace("\"", "\\\"");
        String metricsJson = String.format(
                "{\"instrumentsIssued\":%d,\"totalTradeValue\":%.2f,\"facilityUtilisationRate\":%.2f,\"avgProcessingDays\":%.2f,\"complianceFlags\":%d,\"drawingSuccessRate\":%.2f,\"clientId\":%s,\"clientName\":\"%s\"}",
                instrumentsIssued, totalTradeValue, facilityUtilisationRate, avgProcessingDays, complianceFlags, drawingSuccessRate,
                clientId != null ? clientId : "null", safeClientName
        );

        TradeReport report = new TradeReport(scope, metricsJson);
        report.setGeneratedDate(LocalDateTime.now());
        TradeReport saved = tradeReportRepository.save(report);

        logger.info("Trade report successfully generated for client '{}' and saved with ID={}", clientName, saved.getId());
        return saved;
    }

    // ─── Single Report Lookup ─────────────────────────────────────────────────

    public TradeReport getReportById(Long id) {
        logger.debug("Retrieving trade report by id={}", id);
        return tradeReportRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Trade report not found with id: " + id));
    }

    // ─── Report Export (CSV / EXCEL / PDF) ────────────────────────────────────

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    /**
     * Builds a downloadable representation of the report. Because no PDF/Excel library is on
     * the classpath, all formats are rendered as CSV bytes (Excel opens CSV natively; the PDF
     * option is a documented CSV fallback). Content-Type/Disposition are chosen by the controller.
     */
    public byte[] exportReport(Long id, String format) {
        TradeReport report = getReportById(id);
        String fmt = format == null ? "CSV" : format.trim().toUpperCase();
        logger.info("Exporting trade report id={} as format={}", id, fmt);

        StringBuilder sb = new StringBuilder();
        sb.append("Report ID,Scope,Generated Date\n");
        String generated = report.getGeneratedDate() != null
                ? report.getGeneratedDate().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) : "";
        sb.append(csv(String.valueOf(report.getId())))
                .append(',').append(csv(report.getScope() != null ? report.getScope().name() : ""))
                .append(',').append(csv(generated)).append('\n');
        sb.append('\n');
        sb.append("Metric,Value\n");

        try {
            Map<String, Object> metrics = OBJECT_MAPPER.readValue(
                    report.getMetrics() != null ? report.getMetrics() : "{}", Map.class);
            for (Map.Entry<String, Object> e : metrics.entrySet()) {
                sb.append(csv(e.getKey())).append(',')
                        .append(csv(String.valueOf(e.getValue()))).append('\n');
            }
        } catch (Exception ex) {
            logger.warn("Could not parse report metrics JSON for id={}, embedding raw value: {}", id, ex.getMessage());
            sb.append(csv("raw")).append(',').append(csv(report.getMetrics())).append('\n');
        }

        if (!"CSV".equals(fmt) && !"EXCEL".equals(fmt) && !"PDF".equals(fmt)) {
            logger.warn("Unknown export format '{}' requested for report id={}; defaulting to CSV", fmt, id);
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private String csv(String value) {
        if (value == null) return "";
        if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    // ─── Scheduled Daily Report Generation ────────────────────────────────────

    @Transactional
    public int generateDailyReports() {
        logger.info("Generating standard daily trade report (scheduled)");
        generateReport(ReportScope.PERIOD);
        return 1;
    }
}
