package com.tradevault.service;

import com.tradevault.entity.*;
import com.tradevault.entity.enums.*;
import com.tradevault.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class TradeAnalyticsServiceImpl implements TradeAnalyticsService {

    private static final Logger logger = LoggerFactory.getLogger(TradeAnalyticsServiceImpl.class);

    private final LetterOfCreditRepository lcRepository;
    private final BankGuaranteeRepository bgRepository;
    private final ExportBillRepository billRepository;
    private final CreditFacilityRepository facilityRepository;
    private final SanctionsScreeningRepository screeningRepository;
    private final ComplianceCaseRepository caseRepository;

    public TradeAnalyticsServiceImpl(
            LetterOfCreditRepository lcRepository,
            BankGuaranteeRepository bgRepository,
            ExportBillRepository billRepository,
            CreditFacilityRepository facilityRepository,
            SanctionsScreeningRepository screeningRepository,
            ComplianceCaseRepository caseRepository) {
        this.lcRepository = lcRepository;
        this.bgRepository = bgRepository;
        this.billRepository = billRepository;
        this.facilityRepository = facilityRepository;
        this.screeningRepository = screeningRepository;
        this.caseRepository = caseRepository;
    }

    // ─── Global Analytics Summary ─────────────────────────────────────────────

    public Map<String, Object> getAnalyticsSummary() {
        return getAnalyticsSummary(null, null, null);
    }

    public Map<String, Object> getAnalyticsSummary(Long clientId, LocalDate dateFrom, LocalDate dateTo) {
        if (clientId != null) {
            return getAnalyticsSummaryForClient(clientId, dateFrom, dateTo);
        }
        logger.info("Generating global trade analytics summary (dateFrom={}, dateTo={})", dateFrom, dateTo);

        List<LetterOfCredit> lcs = lcRepository.findAll();
        List<BankGuarantee> bgs = bgRepository.findAll();
        List<ExportBill> bills = billRepository.findAll();
        List<CreditFacility> facilities = facilityRepository.findAll();
        logger.debug("Analytics data loaded: {} LCs, {} BGs, {} Bills, {} Facilities", lcs.size(), bgs.size(), bills.size(), facilities.size());

        long totalScreenings = screeningRepository.count();
        long openComplianceCases = caseRepository.countByCaseStatus(ComplianceCaseStatus.OPEN);

        return buildSummary(lcs, bgs, bills, facilities, totalScreenings, openComplianceCases, dateFrom, dateTo);
    }

    // ─── Client-Scoped Analytics Summary ─────────────────────────────────────

    public Map<String, Object> getAnalyticsSummaryForClient(Long clientId) {
        return getAnalyticsSummaryForClient(clientId, null, null);
    }

    public Map<String, Object> getAnalyticsSummaryForClient(Long clientId, LocalDate dateFrom, LocalDate dateTo) {
        logger.info("Generating client-scoped analytics summary for clientId={} (dateFrom={}, dateTo={})", clientId, dateFrom, dateTo);

        List<LetterOfCredit> lcs = lcRepository.findByClientId(clientId);
        List<BankGuarantee> bgs = bgRepository.findByClientId(clientId);
        List<ExportBill> bills = billRepository.findByClientId(clientId);
        List<CreditFacility> facilities = facilityRepository.findByClientId(clientId);
        logger.debug("Client analytics data loaded for clientId={}: {} LCs, {} BGs, {} Bills, {} Facilities",
                clientId, lcs.size(), bgs.size(), bills.size(), facilities.size());

        return buildSummary(lcs, bgs, bills, facilities, 0L, 0L, dateFrom, dateTo);
    }

    // ─── Relationship-Manager-Scoped Analytics Summary ────────────────────────

    public Map<String, Object> getAnalyticsSummaryForRelationshipManager(Long rmId) {
        return getAnalyticsSummaryForRelationshipManager(rmId, null, null);
    }

    public Map<String, Object> getAnalyticsSummaryForRelationshipManager(Long rmId, LocalDate dateFrom, LocalDate dateTo) {
        logger.info("Generating analytics summary for relationshipManagerId={} (dateFrom={}, dateTo={})", rmId, dateFrom, dateTo);

        List<LetterOfCredit> lcs = lcRepository.findByClientRelationshipManagerId(rmId);
        List<BankGuarantee> bgs = bgRepository.findByClientRelationshipManagerId(rmId);
        List<ExportBill> bills = billRepository.findByClientRelationshipManagerId(rmId);
        List<CreditFacility> facilities = facilityRepository.findByClientRelationshipManagerId(rmId);
        logger.debug("Relationship manager analytics data loaded for rmId={}: {} LCs, {} BGs, {} Bills, {} Facilities",
                rmId, lcs.size(), bgs.size(), bills.size(), facilities.size());

        return buildSummary(lcs, bgs, bills, facilities, 0L, 0L, dateFrom, dateTo);
    }

    // ─── Detailed Analytics ───────────────────────────────────────────────────

    public Map<String, Object> getAnalyticsDetails(Long clientId, LocalDate dateFrom, LocalDate dateTo) {
        if (clientId != null) {
            return getAnalyticsDetailsForClient(clientId, dateFrom, dateTo);
        }
        logger.info("Generating global analytics details (dateFrom={}, dateTo={})", dateFrom, dateTo);
        List<LetterOfCredit> lcs = lcRepository.findAll();
        List<BankGuarantee> bgs = bgRepository.findAll();
        List<ExportBill> bills = billRepository.findAll();
        List<CreditFacility> facilities = facilityRepository.findAll();
        long totalScreenings = screeningRepository.count();
        long openComplianceCases = caseRepository.countByCaseStatus(ComplianceCaseStatus.OPEN);
        return buildDetails(lcs, bgs, bills, facilities, totalScreenings, openComplianceCases, dateFrom, dateTo);
    }

    public Map<String, Object> getAnalyticsDetailsForClient(Long clientId, LocalDate dateFrom, LocalDate dateTo) {
        logger.info("Generating client-scoped analytics details for clientId={} (dateFrom={}, dateTo={})", clientId, dateFrom, dateTo);
        List<LetterOfCredit> lcs = lcRepository.findByClientId(clientId);
        List<BankGuarantee> bgs = bgRepository.findByClientId(clientId);
        List<ExportBill> bills = billRepository.findByClientId(clientId);
        List<CreditFacility> facilities = facilityRepository.findByClientId(clientId);
        return buildDetails(lcs, bgs, bills, facilities, 0L, 0L, dateFrom, dateTo);
    }

    public Map<String, Object> getAnalyticsDetailsForRelationshipManager(Long rmId, LocalDate dateFrom, LocalDate dateTo) {
        logger.info("Generating analytics details for relationshipManagerId={} (dateFrom={}, dateTo={})", rmId, dateFrom, dateTo);
        List<LetterOfCredit> lcs = lcRepository.findByClientRelationshipManagerId(rmId);
        List<BankGuarantee> bgs = bgRepository.findByClientRelationshipManagerId(rmId);
        List<ExportBill> bills = billRepository.findByClientRelationshipManagerId(rmId);
        List<CreditFacility> facilities = facilityRepository.findByClientRelationshipManagerId(rmId);
        return buildDetails(lcs, bgs, bills, facilities, 0L, 0L, dateFrom, dateTo);
    }

    // ─── Shared Computation ───────────────────────────────────────────────────

    /**
     * Computes the analytics summary map from the supplied instrument lists. When a date range is
     * provided, instruments are filtered by their business date (LC/BG issue date, bill date).
     * Credit facilities carry no activity date, so facility limit/utilisation metrics are computed
     * over all supplied facilities regardless of the range (params accepted gracefully).
     */
    private Map<String, Object> buildSummary(List<LetterOfCredit> lcsIn, List<BankGuarantee> bgsIn,
                                             List<ExportBill> billsIn, List<CreditFacility> facilities,
                                             long totalScreenings, long openComplianceCases,
                                             LocalDate dateFrom, LocalDate dateTo) {
        Map<String, Object> summary = new LinkedHashMap<>();

        List<LetterOfCredit> lcs = new ArrayList<>();
        for (LetterOfCredit lc : lcsIn) {
            if (withinRange(lc.getIssueDate(), dateFrom, dateTo)) lcs.add(lc);
        }
        List<BankGuarantee> bgs = new ArrayList<>();
        for (BankGuarantee bg : bgsIn) {
            if (withinRange(bg.getIssueDate(), dateFrom, dateTo)) bgs.add(bg);
        }
        List<ExportBill> bills = new ArrayList<>();
        for (ExportBill bill : billsIn) {
            if (withinRange(billDate(bill), dateFrom, dateTo)) bills.add(bill);
        }

        // Active Exposure — null-safe so a single row with a null amount cannot NPE and 500 the dashboard.
        BigDecimal lcExposure = lcs.stream()
                .filter(lc -> lc.getStatus() == LetterOfCreditStatus.ACTIVE || lc.getStatus() == LetterOfCreditStatus.AMENDED)
                .map(lc -> lc.getAmount() != null ? lc.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal bgExposure = bgs.stream()
                .filter(bg -> bg.getStatus() == BankGuaranteeStatus.ACTIVE)
                .map(bg -> bg.getAmount() != null ? bg.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal billExposure = bills.stream()
                .filter(bill -> bill.getStatus() == ExportBillStatus.DOCUMENTS_SENT || bill.getStatus() == ExportBillStatus.ACCEPTED)
                .map(bill -> bill.getAmount() != null ? bill.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalExposure = lcExposure.add(bgExposure).add(billExposure);

        // Overdue Amount (sum of outstanding / overdue bills)
        BigDecimal overdueAmount = bills.stream()
                .filter(bill -> bill.getStatus() == ExportBillStatus.OVERDUE)
                .map(bill -> bill.getAmount() != null ? bill.getAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long overdueBillsCount = bills.stream().filter(bill -> bill.getStatus() == ExportBillStatus.OVERDUE).count();

        // Facility Limits & Utilisation
        BigDecimal totalLimit = facilities.stream()
                .filter(f -> f.getStatus() == CreditFacilityStatus.ACTIVE)
                .map(f -> f.getLimitAmount() != null ? f.getLimitAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalUtilized = facilities.stream()
                .filter(f -> f.getStatus() == CreditFacilityStatus.ACTIVE)
                .map(f -> f.getUtilizedAmount() != null ? f.getUtilizedAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal utilizationRate = totalLimit.compareTo(BigDecimal.ZERO) > 0
                ? totalUtilized.multiply(new BigDecimal("100")).divide(totalLimit, 2, BigDecimal.ROUND_HALF_UP)
                : BigDecimal.ZERO;

        // Counts
        long activeLcsCount = lcs.stream().filter(lc -> lc.getStatus() == LetterOfCreditStatus.ACTIVE).count();
        long activeBgsCount = bgs.stream().filter(bg -> bg.getStatus() == BankGuaranteeStatus.ACTIVE).count();
        long activeBillsCount = bills.stream().filter(bill -> bill.getStatus() != ExportBillStatus.PAID).count();

        summary.put("totalExposure", totalExposure);
        summary.put("lcExposure", lcExposure);
        summary.put("bgExposure", bgExposure);
        summary.put("billExposure", billExposure);
        summary.put("overdueAmount", overdueAmount);
        summary.put("overdueBillsCount", overdueBillsCount);
        summary.put("totalLimit", totalLimit);
        summary.put("totalUtilized", totalUtilized);
        summary.put("utilizationRate", utilizationRate);
        summary.put("activeLcsCount", activeLcsCount);
        summary.put("activeBgsCount", activeBgsCount);
        summary.put("activeBillsCount", activeBillsCount);
        summary.put("totalScreenings", totalScreenings);
        summary.put("openComplianceCases", openComplianceCases);

        logger.info("Analytics summary generated: totalExposure={}, overdueAmount={}, utilizationRate={}%, openComplianceCases={}",
                totalExposure, overdueAmount, utilizationRate, openComplianceCases);
        return summary;
    }

    /**
     * Builds the detailed analytics payload: the aggregate summary plus per-instrument breakdown lists.
     */
    private Map<String, Object> buildDetails(List<LetterOfCredit> lcsIn, List<BankGuarantee> bgsIn,
                                             List<ExportBill> billsIn, List<CreditFacility> facilities,
                                             long totalScreenings, long openComplianceCases,
                                             LocalDate dateFrom, LocalDate dateTo) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("summary", buildSummary(lcsIn, bgsIn, billsIn, facilities, totalScreenings, openComplianceCases, dateFrom, dateTo));

        List<Map<String, Object>> lcList = new ArrayList<>();
        for (LetterOfCredit lc : lcsIn) {
            if (!withinRange(lc.getIssueDate(), dateFrom, dateTo)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", lc.getId());
            m.put("reference", lc.getLcNumber());
            m.put("amount", lc.getAmount());
            m.put("currency", lc.getCurrency());
            m.put("status", lc.getStatus() != null ? lc.getStatus().name() : null);
            m.put("issueDate", lc.getIssueDate());
            m.put("expiryDate", lc.getExpiryDate());
            lcList.add(m);
        }

        List<Map<String, Object>> bgList = new ArrayList<>();
        for (BankGuarantee bg : bgsIn) {
            if (!withinRange(bg.getIssueDate(), dateFrom, dateTo)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", bg.getId());
            m.put("reference", bg.getBgNumber());
            m.put("amount", bg.getAmount());
            m.put("currency", bg.getCurrency());
            m.put("status", bg.getStatus() != null ? bg.getStatus().name() : null);
            m.put("issueDate", bg.getIssueDate());
            m.put("expiryDate", bg.getExpiryDate());
            bgList.add(m);
        }

        List<Map<String, Object>> billList = new ArrayList<>();
        for (ExportBill bill : billsIn) {
            if (!withinRange(billDate(bill), dateFrom, dateTo)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", bill.getId());
            m.put("reference", bill.getBillNumber());
            m.put("amount", bill.getAmount());
            m.put("currency", bill.getCurrency());
            m.put("status", bill.getStatus() != null ? bill.getStatus().name() : null);
            m.put("billDate", bill.getBillDate());
            m.put("maturityDate", bill.getMaturityDate());
            billList.add(m);
        }

        List<Map<String, Object>> facilityList = new ArrayList<>();
        for (CreditFacility f : facilities) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId());
            m.put("limitAmount", f.getLimitAmount());
            m.put("utilizedAmount", f.getUtilizedAmount());
            m.put("status", f.getStatus() != null ? f.getStatus().name() : null);
            facilityList.add(m);
        }

        details.put("letterOfCredits", lcList);
        details.put("bankGuarantees", bgList);
        details.put("exportBills", billList);
        details.put("creditFacilities", facilityList);
        return details;
    }

    private LocalDate billDate(ExportBill bill) {
        if (bill.getBillDate() != null) return bill.getBillDate();
        return bill.getCreatedAt() != null ? bill.getCreatedAt().toLocalDate() : null;
    }

    private boolean withinRange(LocalDate date, LocalDate from, LocalDate to) {
        if (from == null && to == null) return true;
        if (date == null) return false;
        if (from != null && date.isBefore(from)) return false;
        if (to != null && date.isAfter(to)) return false;
        return true;
    }
}
