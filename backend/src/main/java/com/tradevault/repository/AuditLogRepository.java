package com.tradevault.repository;

import com.tradevault.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findByUsernameOrderByTimestampDesc(String username);
    List<AuditLog> findAllByOrderByTimestampDesc();

    /**
     * Filtered, paginated audit-log query. All filters are optional — a null
     * argument disables that filter. {@code module} maps to the entityType column.
     */
    @Query("SELECT a FROM AuditLog a WHERE " +
            "(:userId IS NULL OR a.userId = :userId) AND " +
            "(:module IS NULL OR a.entityType = :module) AND " +
            "(:dateFrom IS NULL OR a.timestamp >= :dateFrom) AND " +
            "(:dateTo IS NULL OR a.timestamp <= :dateTo)")
    Page<AuditLog> findFiltered(@Param("userId") Long userId,
                                @Param("module") String module,
                                @Param("dateFrom") LocalDateTime dateFrom,
                                @Param("dateTo") LocalDateTime dateTo,
                                Pageable pageable);
}
