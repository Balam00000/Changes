package com.tradevault.service;

import com.tradevault.entity.AuditLog;
import com.tradevault.repository.AuditLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class AuditLogServiceImpl implements AuditLogService {

    private static final Logger logger = LoggerFactory.getLogger(AuditLogServiceImpl.class);

    private final AuditLogRepository auditLogRepository;

    public AuditLogServiceImpl(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional
    public void log(Long userId, String username, String action, String details, String ipAddress) {
        logger.debug("Persisting audit log: userId={}, username='{}', action='{}', ip='{}'",
                userId, username, action, ipAddress);
        try {
            AuditLog auditLog = new AuditLog(userId, username, action, details, ipAddress);
            auditLogRepository.save(auditLog);
            logger.debug("Audit log persisted successfully: action='{}', username='{}'", action, username);
        } catch (Exception e) {
            // Audit log failures must never interrupt core business operations
            logger.error("AUDIT LOG FAILURE — failed to persist audit entry: action='{}', username='{}', error='{}'",
                    action, username, e.getMessage(), e);
        }
    }

    public List<AuditLog> getAllLogs() {
        logger.debug("Fetching all audit logs ordered by timestamp");
        List<AuditLog> logs = auditLogRepository.findAllByOrderByTimestampDesc();
        logger.info("Retrieved {} audit log entries", logs.size());
        return logs;
    }

    public Page<AuditLog> getLogs(Long userId, String module, LocalDateTime dateFrom, LocalDateTime dateTo, Pageable pageable) {
        logger.debug("Fetching filtered audit logs: userId={}, module='{}', dateFrom={}, dateTo={}, page={}, size={}",
                userId, module, dateFrom, dateTo, pageable.getPageNumber(), pageable.getPageSize());
        Page<AuditLog> logs = auditLogRepository.findFiltered(userId, module, dateFrom, dateTo, pageable);
        logger.info("Retrieved {} audit log entries (page {}/{})",
                logs.getNumberOfElements(), logs.getNumber(), logs.getTotalPages());
        return logs;
    }
}
