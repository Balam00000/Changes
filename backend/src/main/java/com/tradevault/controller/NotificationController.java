package com.tradevault.controller;

import com.tradevault.dto.ApiResponse;
import com.tradevault.entity.Notification;
import com.tradevault.entity.User;
import com.tradevault.entity.enums.NotificationCategory;
import com.tradevault.entity.enums.NotificationStatus;
import com.tradevault.repository.NotificationRepository;
import com.tradevault.repository.UserRepository;
import com.tradevault.security.TradeSecurityService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/notifications")
@CrossOrigin(origins = "*")
public class NotificationController {

    private static final Logger logger = LoggerFactory.getLogger(NotificationController.class);

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final TradeSecurityService tradeSecurityService;

    public NotificationController(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            TradeSecurityService tradeSecurityService) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.tradeSecurityService = tradeSecurityService;
    }

    /**
     * Retrieve the CURRENT authenticated user's notifications with optional
     * filtering by status (UNREAD/READ/DISMISSED) and category, plus pagination.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<Page<Notification>>> getMyNotifications(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            Principal principal) {
        logger.debug("GetMyNotifications requested by username='{}', status='{}', category='{}', page={}, size={}",
                principal.getName(), status, category, page, size);

        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));

        NotificationStatus statusEnum = parseStatus(status);
        NotificationCategory categoryEnum = parseCategory(category);

        Page<Notification> result;
        if (statusEnum != null && categoryEnum != null) {
            result = notificationRepository.findByUserIdAndStatusAndCategory(user.getId(), statusEnum, categoryEnum, pageable);
        } else if (statusEnum != null) {
            result = notificationRepository.findByUserIdAndStatus(user.getId(), statusEnum, pageable);
        } else if (categoryEnum != null) {
            result = notificationRepository.findByUserIdAndCategory(user.getId(), categoryEnum, pageable);
        } else {
            result = notificationRepository.findByUserId(user.getId(), pageable);
        }

        logger.info("Retrieved {} notifications (page {}/{}) for userId={}",
                result.getNumberOfElements(), result.getNumber(), result.getTotalPages(), user.getId());
        return ResponseEntity.ok(ApiResponse.success("Notifications fetched", result));
    }

    private NotificationStatus parseStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        for (NotificationStatus ns : NotificationStatus.values()) {
            if (ns.name().equalsIgnoreCase(status.trim())) {
                return ns;
            }
        }
        throw new IllegalArgumentException("Unknown notification status: " + status);
    }

    private NotificationCategory parseCategory(String category) {
        if (category == null || category.isBlank()) {
            return null;
        }
        for (NotificationCategory nc : NotificationCategory.values()) {
            if (nc.name().equalsIgnoreCase(category.trim())) {
                return nc;
            }
        }
        throw new IllegalArgumentException("Unknown notification category: " + category);
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<ApiResponse<List<Notification>>> getNotifications(@PathVariable Long userId,
            Principal principal) {
        logger.debug("GetNotifications for userId={} requested by username='{}'", userId, principal.getName());
        tradeSecurityService.verifyUserAccess(userId, principal);
        List<Notification> notifications = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
        logger.info("Retrieved {} notifications for userId={}", notifications.size(), userId);
        return ResponseEntity.ok(ApiResponse.success("Notifications fetched", notifications));
    }

    @GetMapping("/user/{userId}/unread")
    public ResponseEntity<ApiResponse<List<Notification>>> getUnreadNotifications(@PathVariable Long userId,
            Principal principal) {
        logger.debug("GetUnreadNotifications for userId={} requested by username='{}'", userId, principal.getName());
        tradeSecurityService.verifyUserAccess(userId, principal);
        List<Notification> notifications = notificationRepository.findByUserIdAndStatusOrderByCreatedAtDesc(userId,
                NotificationStatus.UNREAD);
        logger.info("Retrieved {} unread notifications for userId={}", notifications.size(), userId);
        return ResponseEntity.ok(ApiResponse.success("Unread notifications fetched", notifications));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(@PathVariable Long id, Principal principal) {
        logger.debug("MarkAsRead for notificationId={} requested by username='{}'", id, principal.getName());
        Notification notification = notificationRepository.findById(id).orElseThrow();
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        if (!notification.getUserId().equals(user.getId())) {
            logger.warn("Mark-as-read denied: username='{}' attempted to update notificationId={} owned by userId={}",
                    user.getUsername(), id, notification.getUserId());
            throw new AccessDeniedException("You do not have permission to modify this notification");
        }
        notification.setIsRead(true);
        notificationRepository.save(notification);
        logger.info("Notification marked as read: notificationId={}, userId={}", id, user.getId());
        return ResponseEntity.ok(ApiResponse.success("Notification marked as read"));
    }

    @PutMapping("/{id}/dismiss")
    public ResponseEntity<ApiResponse<Void>> dismiss(@PathVariable Long id, Principal principal) {
        logger.debug("Dismiss for notificationId={} requested by username='{}'", id, principal.getName());
        Notification notification = notificationRepository.findById(id).orElseThrow();
        User user = userRepository.findByUsername(principal.getName()).orElseThrow();
        if (!notification.getUserId().equals(user.getId())) {
            logger.warn("Dismiss denied: username='{}' attempted to update notificationId={} owned by userId={}",
                    user.getUsername(), id, notification.getUserId());
            throw new AccessDeniedException("You do not have permission to modify this notification");
        }
        notification.setStatus(NotificationStatus.DISMISSED);
        notificationRepository.save(notification);
        logger.info("Notification dismissed: notificationId={}, userId={}", id, user.getId());
        return ResponseEntity.ok(ApiResponse.success("Notification dismissed"));
    }
}
