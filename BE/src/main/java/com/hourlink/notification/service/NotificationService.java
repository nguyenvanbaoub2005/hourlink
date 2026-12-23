package com.hourlink.notification.service;

import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.entity.Notification;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.NotificationRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * NotificationService — Business logic cho hệ thống thông báo HourLink.
 */
@Slf4j
@Service
@Transactional(readOnly = true)
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final ExpoPushService expoPushService;
    private final NotificationStreamService notificationStreamService;
    private final UserRepository userRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this(notificationRepository, null, null, null);
    }

    public NotificationService(NotificationRepository notificationRepository,
                               @Nullable ExpoPushService expoPushService) {
        this(notificationRepository, expoPushService, null, null);
    }

    @Autowired
    public NotificationService(NotificationRepository notificationRepository,
                               @Nullable ExpoPushService expoPushService,
                               @Nullable NotificationStreamService notificationStreamService,
                               @Nullable UserRepository userRepository) {
        this.notificationRepository = notificationRepository;
        this.expoPushService = expoPushService;
        this.notificationStreamService = notificationStreamService;
        this.userRepository = userRepository;
    }

    // ─── Tạo thông báo (internal - gọi từ các service khác) ──────────────────

    /**
     * Tạo thông báo và lưu vào DB.
     * Được gọi từ InvitationService sau mỗi action quan trọng.
     */
    @Transactional
    public void createNotification(User user, NotificationType type,
                                   String title, String body, UUID referenceId) {
        createNotification(user, null, type, title, body, referenceId);
    }

    /**
     * Tạo thông báo kèm người gây ra thông báo (actor).
     *
     * <p>FE dùng {@code actor} để hiển thị ảnh đại diện của người gửi trên
     * thông báo. Truyền {@code null} cho thông báo do hệ thống sinh.</p>
     */
    @Transactional
    public void createNotification(User user, User actor, NotificationType type,
                                   String title, String body, UUID referenceId) {
        Notification notif = Notification.builder()
                .user(user)
                .actor(actor)
                .type(type)
                .title(title)
                .body(body)
                .referenceId(referenceId)
                .isRead(false)
                .build();
        Notification saved = notificationRepository.save(notif);
        NotificationResponse response = mapToResponse(saved);
        log.info("Notification [{}] created for user: {}", type, user.getEmail());

        if (user.getId() != null) {
            UUID targetUserId = user.getId();
            if (expoPushService != null) {
                runAfterCommit(() -> expoPushService.sendPushToUser(
                        targetUserId, type, title, body, referenceId));
            }
            if (notificationStreamService != null && notificationStreamService.hasActiveSubscribers(targetUserId)) {
                long unreadCount = notificationRepository.countByUser_EmailAndIsReadFalse(user.getEmail());
                runAfterCommit(() -> notificationStreamService.pushNotification(
                        targetUserId, response, unreadCount));
            }
        }
    }

    /** Mở luồng SSE nhận thông báo thời gian thực cho user hiện tại (không giữ transaction DB). */
    public SseEmitter subscribeMyNotifications() {
        if (notificationStreamService == null || userRepository == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Dịch vụ thông báo thời gian thực chưa sẵn sàng.");
        }
        String email = SecurityUtil.getCurrentUserEmail();
        User currentUser = userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
        long unreadCount = notificationRepository.countByUser_EmailAndIsReadFalse(email);
        return notificationStreamService.subscribe(currentUser.getId(), unreadCount);
    }

    // ─── Đọc thông báo (user) ─────────────────────────────────────────────────

    /** Danh sách thông báo của user hiện tại (mới nhất trước) */
    public List<NotificationResponse> getMyNotifications() {
        String email = SecurityUtil.getCurrentUserEmail();
        return notificationRepository.findAllByUser_EmailOrderByCreatedAtDesc(email)
                .stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    /** Số thông báo chưa đọc */
    public long getUnreadCount() {
        String email = SecurityUtil.getCurrentUserEmail();
        return notificationRepository.countByUser_EmailAndIsReadFalse(email);
    }

    // ─── Đánh dấu đã đọc ─────────────────────────────────────────────────────

    /** Đánh dấu một thông báo đã đọc */
    @Transactional
    public NotificationResponse markRead(UUID id) {
        String email = SecurityUtil.getCurrentUserEmail();
        Notification notif = notificationRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        // Chỉ owner mới được đánh dấu
        if (!notif.getUser().getEmail().equals(email)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }

        notif.setIsRead(true);
        Notification saved = notificationRepository.save(notif);
        UUID ownerId = notif.getUser().getId();
        if (notificationStreamService != null && ownerId != null
                && notificationStreamService.hasActiveSubscribers(ownerId)) {
            long unreadCount = notificationRepository.countByUser_EmailAndIsReadFalse(email);
            runAfterCommit(() -> notificationStreamService.pushUnreadCount(ownerId, unreadCount));
        }
        return mapToResponse(saved);
    }

    /** Đánh dấu tất cả thông báo của user hiện tại là đã đọc */
    @Transactional
    public void markAllRead() {
        String email = SecurityUtil.getCurrentUserEmail();
        notificationRepository.markAllReadByEmail(email);
        log.info("Marked all notifications as read for: {}", email);

        if (notificationStreamService != null && userRepository != null) {
            userRepository.findByEmail(email).ifPresent(user -> {
                UUID userId = user.getId();
                if (userId != null && notificationStreamService.hasActiveSubscribers(userId)) {
                    runAfterCommit(() -> notificationStreamService.pushUnreadCount(userId, 0L));
                }
            });
        }
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    // ─── Mapper ───────────────────────────────────────────────────────────────

    private NotificationResponse mapToResponse(Notification n) {
        return NotificationResponse.builder()
                .id(n.getId())
                .type(n.getType())
                .title(n.getTitle())
                .body(n.getBody())
                .actorId(n.getActor() != null ? n.getActor().getId() : null)
                .actorName(n.getActor() != null ? n.getActor().getFullName() : null)
                .actorAvatarUrl(n.getActor() != null ? n.getActor().getAvatarUrl() : null)
                .referenceId(n.getReferenceId())
                .isRead(n.getIsRead())
                .createdAt(n.getCreatedAt() != null ? n.getCreatedAt() : Instant.now())
                .build();
    }
}
