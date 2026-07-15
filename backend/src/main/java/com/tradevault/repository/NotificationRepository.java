package com.tradevault.repository;

import com.tradevault.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

import com.tradevault.entity.enums.NotificationCategory;
import com.tradevault.entity.enums.NotificationStatus;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {
    List<Notification> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<Notification> findByUserIdAndStatusOrderByCreatedAtDesc(Long userId, NotificationStatus status);
    long countByUserIdAndStatus(Long userId, NotificationStatus status);

    // Paginated + optional filtering for the current-user notifications API
    Page<Notification> findByUserId(Long userId, Pageable pageable);
    Page<Notification> findByUserIdAndStatus(Long userId, NotificationStatus status, Pageable pageable);
    Page<Notification> findByUserIdAndCategory(Long userId, NotificationCategory category, Pageable pageable);
    Page<Notification> findByUserIdAndStatusAndCategory(Long userId, NotificationStatus status, NotificationCategory category, Pageable pageable);
}
