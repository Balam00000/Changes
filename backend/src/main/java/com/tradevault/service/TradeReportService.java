package com.tradevault.service;

import com.tradevault.entity.TradeReport;
import com.tradevault.entity.enums.ReportScope;
import java.util.List;

public interface TradeReportService {
    List<TradeReport> getAllReports();
    List<TradeReport> getReportsByScope(ReportScope scope);
    TradeReport generateReport(ReportScope scope);
    TradeReport generateReport(ReportScope scope, Long clientId);

    /** Fetch a single report by its id. */
    TradeReport getReportById(Long id);

    /**
     * Renders a report as a downloadable file body. CSV is fully implemented; EXCEL is emitted
     * as CSV bytes (Excel-openable) and PDF falls back to CSV bytes because no PDF/Excel library
     * is on the classpath.
     */
    byte[] exportReport(Long id, String format);

    /** Generates the standard daily report record(s); returns the number of reports created. */
    int generateDailyReports();
}
