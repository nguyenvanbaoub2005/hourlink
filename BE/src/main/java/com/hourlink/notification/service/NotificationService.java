package com.hourlink.notification.service;

import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.entity.Notification;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.NotificationRepository;
import com.hourlink.user.entity.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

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

    public NotificationService(NotificationRepository notificationRepository) {
        this(notificationRepository, null);
    }

    @Autowired
    public NotificationService(NotificationRepository notificationRepository,
                               @Nullable ExpoPushService expoPushService) {
        this.notificationRepository = notificationRepository;
        this.expoPushService = expoPushService;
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
        notificationRepository.save(notif);
        log.info("Notification [{}] created for user: {}", type, user.getEmail());

        if (expoPushService != null && user.getId() != null) {
            UUID targetUserId = user.getId();
            Runnable dispatch = () -> expoPushService.sendPushToUser(
                    targetUserId, type, title, body, referenceId);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        dispatch.run();
                    }
                });
            } else {
                dispatch.run();
            }
        }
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
        return mapToResponse(notificationRepository.save(notif));
    }

    /** Đánh dấu tất cả thông báo của user hiện tại là đã đọc */
    @Transactional
    public void markAllRead() {
        String email = SecurityUtil.getCurrentUserEmail();
        notificationRepository.markAllReadByEmail(email);
        log.info("Marked all notifications as read for: {}", email);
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
                .createdAt(n.getCreatedAt())
                .build();
    }
}
