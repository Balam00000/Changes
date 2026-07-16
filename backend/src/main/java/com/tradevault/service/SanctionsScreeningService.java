package com.tradevault.service;

import com.tradevault.entity.ComplianceCase;
import com.tradevault.entity.SanctionsScreening;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.List;

public interface SanctionsScreeningService {
    SanctionsScreening screenEntity(String entityName, String entityType, String txType, String txId);
    List<SanctionsScreening> getAllScreenings();
    Page<SanctionsScreening> getScreenings(Pageable pageable);
    List<ComplianceCase> getAllCases();
    ComplianceCase resolveCase(Long caseId, String statusStr, String notes, String resolver);

    /**
     * Send reminder notifications for compliance cases still pending review
     * (status OPEN or UNDER_INVESTIGATION). Reminders go to the case's assigned
     * officer, or to all COMPLIANCE users when the case is unassigned.
     *
     * @return the number of pending cases for which a reminder was dispatched
     */
    int notifyPendingComplianceCases();
}
