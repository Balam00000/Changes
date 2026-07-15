package com.tradevault.service;

import com.tradevault.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDateTime;
import java.util.List;

public interface AuditLogService {
    void log(Long userId, String username, String action, String details, String ipAddress);
    List<AuditLog> getAllLogs();
    Page<AuditLog> getLogs(Long userId, String module, LocalDateTime dateFrom, LocalDateTime dateTo, Pageable pageable);
}
