package com.hourlink.admin.service;

import com.hourlink.admin.dto.request.AdminBroadcastRequest;
import com.hourlink.admin.dto.response.AdminBroadcastOverviewResponse;
import com.hourlink.admin.dto.response.AdminBroadcastResponse;
import com.hourlink.admin.entity.AdminBroadcast;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.admin.enums.BroadcastAudience;
import com.hourlink.admin.repository.AdminBroadcastRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.entity.Notification;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.NotificationRepository;
import com.hourlink.notification.repository.UserPushTokenRepository;
import com.hourlink.notification.service.ExpoPushService;
import com.hourlink.notification.service.NotificationStreamService;
import com.hourlink.user.entity.User;
import com.hourlink.user.enums.UserType;
import com.hourlink.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * AdminBroadcastService — Phát thông báo toàn hệ thống (in-app + Expo Push tùy chọn)
 * tới tất cả người dùng hoạt động hoặc lọc theo Cá nhân / Tổ chức.
 */
@Slf4j
@Service
@Transactional(readOnly = true)
public class AdminBroadcastService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_PAGE_SIZE = 100;
    private static final String DEFAULT_ADMIN_NAME = "Quản trị viên";

    private final AdminBroadcastRepository broadcastRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final UserPushTokenRepository userPushTokenRepository;
    private final ExpoPushService expoPushService;
    private final AdminAuditService adminAuditService;
    private final NotificationStreamService notificationStreamService;

    private record RealtimeDelivery(UUID userId, NotificationResponse response, long unreadCount) {}

    public AdminBroadcastService(
            AdminBroadcastRepository broadcastRepository,
            UserRepository userRepository,
            NotificationRepository notificationRepository,
            UserPushTokenRepository userPushTokenRepository,
            @Nullable ExpoPushService expoPushService,
            @Nullable AdminAuditService adminAuditService) {
        this(
                broadcastRepository,
                userRepository,
                notificationRepository,
                userPushTokenRepository,
                expoPushService,
                adminAuditService,
                null);
    }

    @Autowired
    public AdminBroadcastService(
            AdminBroadcastRepository broadcastRepository,
            UserRepository userRepository,
            NotificationRepository notificationRepository,
            UserPushTokenRepository userPushTokenRepository,
            @Nullable ExpoPushService expoPushService,
            @Nullable AdminAuditService adminAuditService,
            @Nullable NotificationStreamService notificationStreamService) {
        this.broadcastRepository = broadcastRepository;
        this.userRepository = userRepository;
        this.notificationRepository = notificationRepository;
        this.userPushTokenRepository = userPushTokenRepository;
        this.expoPushService = expoPushService;
        this.adminAuditService = adminAuditService;
        this.notificationStreamService = notificationStreamService;
    }

    public AdminBroadcastOverviewResponse getOverview() {
        Instant startOfToday = LocalDate.now(BUSINESS_ZONE).atStartOfDay(BUSINESS_ZONE).toInstant();
        long totalBroadcasts = broadcastRepository.count();
        long broadcastsToday = broadcastRepository.countByCreatedAtGreaterThanEqual(startOfToday);
        long totalDelivered = broadcastRepository.sumRecipientCount();
        long allUsersCount = userRepository.countActiveNonAdminUsersByType(null);
        long individualCount = userRepository.countActiveNonAdminUsersByType(UserType.individual);
        long organizationCount = userRepository.countActiveNonAdminUsersByType(UserType.organization);

        return new AdminBroadcastOverviewResponse(
                totalBroadcasts,
                broadcastsToday,
                totalDelivered,
                allUsersCount,
                individualCount,
                organizationCount);
    }

    public Page<AdminBroadcastResponse> getHistory(BroadcastAudience audience, Pageable pageable) {
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.min(Math.max(1, pageable.getPageSize()), MAX_PAGE_SIZE);
        Pageable sanitized = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<AdminBroadcast> result = audience != null
                ? broadcastRepository.findAllByAudienceOrderByCreatedAtDesc(audience, sanitized)
                : broadcastRepository.findAllByOrderByCreatedAtDesc(sanitized);
        return result.map(this::toResponse);
    }

    @Transactional
    public AdminBroadcastResponse sendBroadcast(AdminBroadcastRequest request, String adminEmail) {
        if (request == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Nội dung gửi thông báo không được để trống");
        }
        String title = request.getTitle() == null ? "" : request.getTitle().trim();
        String body = request.getBody() == null ? "" : request.getBody().trim();
        BroadcastAudience audience = request.getAudience();

        if (title.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Tiêu đề thông báo không được để trống");
        }
        if (title.length() > 200) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Tiêu đề thông báo tối đa 200 ký tự");
        }
        if (body.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Nội dung thông báo không được để trống");
        }
        if (body.length() > 2000) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Nội dung thông báo tối đa 2000 ký tự");
        }
        if (audience == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Vui lòng chọn nhóm người nhận");
        }

        User admin = (adminEmail != null && !adminEmail.isBlank())
                ? userRepository.findByEmail(adminEmail.trim()).orElse(null)
                : null;
        String finalAdminEmail = adminEmail != null && !adminEmail.isBlank()
                ? adminEmail.trim()
                : (admin != null ? admin.getEmail() : "");
        String finalAdminName = (admin != null && admin.getFullName() != null && !admin.getFullName().isBlank())
                ? admin.getFullName().trim()
                : DEFAULT_ADMIN_NAME;

        List<User> recipients = userRepository.findActiveNonAdminUsersByType(toUserType(audience));
        if (recipients == null) {
            recipients = List.of();
        }

        List<UUID> pushTargetUserIds = List.of();
        if (request.isSendPush() && expoPushService != null && !recipients.isEmpty()) {
            List<UUID> recipientIds = recipients.stream()
                    .map(User::getId)
                    .filter(id -> id != null)
                    .toList();
            if (!recipientIds.isEmpty()) {
                List<UUID> withTokens = userPushTokenRepository.findDistinctUserIdsWithTokens(recipientIds);
                if (withTokens != null) {
                    pushTargetUserIds = withTokens;
                }
            }
        }

        AdminBroadcast broadcast = AdminBroadcast.builder()
                .admin(admin)
                .adminEmail(finalAdminEmail)
                .adminName(finalAdminName)
                .title(title)
                .body(body)
                .audience(audience)
                .sendPush(request.isSendPush())
                .recipientCount(recipients.size())
                .pushQueuedCount(pushTargetUserIds.size())
                .build();
        broadcast = broadcastRepository.save(broadcast);

        UUID broadcastId = broadcast.getId();
        List<RealtimeDelivery> realtimeDeliveries = new ArrayList<>();
        if (!recipients.isEmpty()) {
            List<Notification> notifications = new ArrayList<>(recipients.size());
            for (User recipient : recipients) {
                notifications.add(Notification.builder()
                        .user(recipient)
                        .actor(admin)
                        .type(NotificationType.SYSTEM_BROADCAST)
                        .title(title)
                        .body(body)
                        .referenceId(broadcastId)
                        .isRead(false)
                        .build());
            }
            List<Notification> savedNotifications = notificationRepository.saveAll(notifications);
            if (savedNotifications == null || savedNotifications.isEmpty()) {
                savedNotifications = notifications;
            }

            if (notificationStreamService != null) {
                for (Notification saved : savedNotifications) {
                    User recipient = saved.getUser();
                    UUID recipientId = recipient != null ? recipient.getId() : null;
                    if (recipientId == null || !notificationStreamService.hasActiveSubscribers(recipientId)) {
                        continue;
                    }
                    NotificationResponse payload = NotificationResponse.builder()
                            .id(saved.getId())
                            .type(NotificationType.SYSTEM_BROADCAST)
                            .title(title)
                            .body(body)
                            .actorId(admin != null ? admin.getId() : null)
                            .actorName(admin != null ? admin.getFullName() : null)
                            .actorAvatarUrl(admin != null ? admin.getAvatarUrl() : null)
                            .referenceId(broadcastId)
                            .isRead(false)
                            .createdAt(saved.getCreatedAt() != null ? saved.getCreatedAt() : Instant.now())
                            .build();
                    long unreadCount = recipient.getEmail() != null
                            ? notificationRepository.countByUser_EmailAndIsReadFalse(recipient.getEmail())
                            : 1L;
                    realtimeDeliveries.add(new RealtimeDelivery(recipientId, payload, unreadCount));
                }
            }
        }

        if (!realtimeDeliveries.isEmpty() && notificationStreamService != null) {
            List<RealtimeDelivery> deliveriesCopy = List.copyOf(realtimeDeliveries);
            runAfterCommit(() -> {
                for (RealtimeDelivery delivery : deliveriesCopy) {
                    notificationStreamService.pushNotification(
                            delivery.userId(), delivery.response(), delivery.unreadCount());
                }
            });
        }

        if (!pushTargetUserIds.isEmpty() && expoPushService != null) {
            List<UUID> targetsCopy = List.copyOf(pushTargetUserIds);
            runAfterCommit(() -> {
                for (UUID targetUserId : targetsCopy) {
                    expoPushService.sendPushToUser(
                            targetUserId, NotificationType.SYSTEM_BROADCAST, title, body, broadcastId);
                }
            });
        }

        if (adminAuditService != null) {
            adminAuditService.record(
                    finalAdminEmail,
                    "BROADCAST_SEND",
                    AdminAuditTargetType.BROADCAST,
                    broadcastId,
                    audience.name(),
                    "Gửi thông báo tới " + recipients.size() + " người dùng (" + audience.name() + "): " + title,
                    body);
        }

        log.info("Admin {} sent broadcast '{}' to {} users ({}) with {} push targets",
                finalAdminEmail, title, recipients.size(), audience, pushTargetUserIds.size());
        return toResponse(broadcast);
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

    private UserType toUserType(BroadcastAudience audience) {
        return switch (audience) {
            case ALL -> null;
            case INDIVIDUAL -> UserType.individual;
            case ORGANIZATION -> UserType.organization;
        };
    }

    private AdminBroadcastResponse toResponse(AdminBroadcast b) {
        return new AdminBroadcastResponse(
                b.getId(),
                b.getTitle(),
                b.getBody(),
                b.getAudience(),
                b.isSendPush(),
                b.getRecipientCount(),
                b.getPushQueuedCount(),
                b.getAdminEmail(),
                b.getAdminName(),
                b.getCreatedAt());
    }
}
