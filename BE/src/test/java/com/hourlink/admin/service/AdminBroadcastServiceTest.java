package com.hourlink.admin.service;

import com.hourlink.admin.dto.request.AdminBroadcastRequest;
import com.hourlink.admin.dto.response.AdminBroadcastOverviewResponse;
import com.hourlink.admin.dto.response.AdminBroadcastResponse;
import com.hourlink.admin.entity.AdminBroadcast;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.admin.enums.BroadcastAudience;
import com.hourlink.admin.repository.AdminBroadcastRepository;
import com.hourlink.common.exception.AppException;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminBroadcastServiceTest {

    @Mock AdminBroadcastRepository broadcastRepository;
    @Mock UserRepository userRepository;
    @Mock NotificationRepository notificationRepository;
    @Mock UserPushTokenRepository userPushTokenRepository;
    @Mock ExpoPushService expoPushService;
    @Mock AdminAuditService adminAuditService;
    @Mock NotificationStreamService notificationStreamService;

    private AdminBroadcastService service;

    @BeforeEach
    void setUp() {
        service = new AdminBroadcastService(
                broadcastRepository,
                userRepository,
                notificationRepository,
                userPushTokenRepository,
                expoPushService,
                adminAuditService);
    }

    @Test
    void sendBroadcast_allWithPush_savesNotificationsDispatchesPushAndLogsAudit() {
        User admin = user("Admin", "admin@hourlink.vn", UserType.admin);
        User u1 = user("An", "an@hourlink.vn", UserType.individual);
        User u2 = user("Bình", "binh@hourlink.vn", UserType.organization);
        UUID broadcastId = UUID.randomUUID();

        when(userRepository.findByEmail("admin@hourlink.vn")).thenReturn(Optional.of(admin));
        when(userRepository.findActiveNonAdminUsersByType(null)).thenReturn(List.of(u1, u2));
        when(userPushTokenRepository.findDistinctUserIdsWithTokens(List.of(u1.getId(), u2.getId())))
                .thenReturn(List.of(u1.getId()));
        when(broadcastRepository.save(any(AdminBroadcast.class))).thenAnswer(inv -> {
            AdminBroadcast b = inv.getArgument(0);
            b.setId(broadcastId);
            b.setCreatedAt(Instant.now());
            return b;
        });

        AdminBroadcastRequest req = AdminBroadcastRequest.builder()
                .title("  Bảo trì hệ thống  ")
                .body("  Hệ thống tạm nghỉ lúc 02:00.  ")
                .audience(BroadcastAudience.ALL)
                .sendPush(true)
                .build();

        AdminBroadcastResponse res = service.sendBroadcast(req, "admin@hourlink.vn");

        assertEquals(broadcastId, res.id());
        assertEquals("Bảo trì hệ thống", res.title());
        assertEquals(2, res.recipientCount());
        assertEquals(1, res.pushQueuedCount());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Notification>> notifCaptor = ArgumentCaptor.forClass(List.class);
        verify(notificationRepository).saveAll(notifCaptor.capture());
        assertEquals(2, notifCaptor.getValue().size());
        assertEquals(NotificationType.SYSTEM_BROADCAST, notifCaptor.getValue().get(0).getType());
        assertEquals(broadcastId, notifCaptor.getValue().get(0).getReferenceId());

        verify(expoPushService).sendPushToUser(
                u1.getId(), NotificationType.SYSTEM_BROADCAST,
                "Bảo trì hệ thống", "Hệ thống tạm nghỉ lúc 02:00.", broadcastId);
        verify(expoPushService, never()).sendPushToUser(
                eq(u2.getId()), any(), any(), any(), any());

        verify(adminAuditService).record(
                eq("admin@hourlink.vn"),
                eq("BROADCAST_SEND"),
                eq(AdminAuditTargetType.BROADCAST),
                eq(broadcastId),
                eq("ALL"),
                any(),
                eq("Hệ thống tạm nghỉ lúc 02:00."));
    }

    @Test
    void sendBroadcast_organizationWithoutPush_filtersAudienceAndSkipsPush() {
        User org = user("CLB Tình Nguyện", "clb@hourlink.vn", UserType.organization);
        when(userRepository.findByEmail("admin@hourlink.vn")).thenReturn(Optional.empty());
        when(userRepository.findActiveNonAdminUsersByType(UserType.organization)).thenReturn(List.of(org));
        when(broadcastRepository.save(any(AdminBroadcast.class))).thenAnswer(inv -> {
            AdminBroadcast b = inv.getArgument(0);
            b.setId(UUID.randomUUID());
            return b;
        });

        AdminBroadcastResponse res = service.sendBroadcast(
                AdminBroadcastRequest.builder()
                        .title("Thông báo cho tổ chức")
                        .body("Vui lòng cập nhật lịch hoạt động tháng mới.")
                        .audience(BroadcastAudience.ORGANIZATION)
                        .sendPush(false)
                        .build(),
                "admin@hourlink.vn");

        assertEquals(1, res.recipientCount());
        assertEquals(0, res.pushQueuedCount());
        verify(userPushTokenRepository, never()).findDistinctUserIdsWithTokens(any());
        verify(expoPushService, never()).sendPushToUser(any(), any(), any(), any(), any());
    }

    @Test
    void sendBroadcast_handlesZeroRecipientsCleanly() {
        when(userRepository.findByEmail("admin@hourlink.vn")).thenReturn(Optional.empty());
        when(userRepository.findActiveNonAdminUsersByType(UserType.individual)).thenReturn(List.of());
        when(broadcastRepository.save(any(AdminBroadcast.class))).thenAnswer(inv -> {
            AdminBroadcast b = inv.getArgument(0);
            b.setId(UUID.randomUUID());
            return b;
        });

        AdminBroadcastResponse res = service.sendBroadcast(
                AdminBroadcastRequest.builder()
                        .title("Tin mới")
                        .body("Nội dung thử nghiệm")
                        .audience(BroadcastAudience.INDIVIDUAL)
                        .sendPush(true)
                        .build(),
                "admin@hourlink.vn");

        assertEquals(0, res.recipientCount());
        assertEquals(0, res.pushQueuedCount());
        verify(notificationRepository, never()).saveAll(any());
    }

    @Test
    void sendBroadcast_rejectsBlankFieldsAndNullAudience() {
        assertThrows(AppException.class, () -> service.sendBroadcast(
                AdminBroadcastRequest.builder().title(" ").body("ok").audience(BroadcastAudience.ALL).build(),
                "admin@hourlink.vn"));
        assertThrows(AppException.class, () -> service.sendBroadcast(
                AdminBroadcastRequest.builder().title("ok").body("  ").audience(BroadcastAudience.ALL).build(),
                "admin@hourlink.vn"));
        assertThrows(AppException.class, () -> service.sendBroadcast(
                AdminBroadcastRequest.builder().title("ok").body("body").audience(null).build(),
                "admin@hourlink.vn"));
    }

    @Test
    void getOverview_returnsAggregatedCounts() {
        when(broadcastRepository.count()).thenReturn(7L);
        when(broadcastRepository.countByCreatedAtGreaterThanEqual(any(Instant.class))).thenReturn(2L);
        when(broadcastRepository.sumRecipientCount()).thenReturn(150L);
        when(userRepository.countActiveNonAdminUsersByType(null)).thenReturn(50L);
        when(userRepository.countActiveNonAdminUsersByType(UserType.individual)).thenReturn(42L);
        when(userRepository.countActiveNonAdminUsersByType(UserType.organization)).thenReturn(8L);

        AdminBroadcastOverviewResponse overview = service.getOverview();
        assertEquals(7L, overview.totalBroadcasts());
        assertEquals(2L, overview.broadcastsToday());
        assertEquals(150L, overview.totalDelivered());
        assertEquals(50L, overview.allUsersCount());
        assertEquals(42L, overview.individualCount());
        assertEquals(8L, overview.organizationCount());
    }

    @Test
    void sendBroadcast_pushesRealtimeSseOnlyToOnlineSubscribers() {
        AdminBroadcastService realtimeService = new AdminBroadcastService(
                broadcastRepository,
                userRepository,
                notificationRepository,
                userPushTokenRepository,
                expoPushService,
                adminAuditService,
                notificationStreamService);

        User admin = user("Admin", "admin@hourlink.vn", UserType.admin);
        User onlineUser = user("Bảo", "bao@hourlink.vn", UserType.individual);
        User offlineUser = user("Lan", "lan@hourlink.vn", UserType.individual);
        UUID broadcastId = UUID.randomUUID();

        when(userRepository.findByEmail("admin@hourlink.vn")).thenReturn(Optional.of(admin));
        when(userRepository.findActiveNonAdminUsersByType(UserType.individual))
                .thenReturn(List.of(onlineUser, offlineUser));
        when(broadcastRepository.save(any(AdminBroadcast.class))).thenAnswer(inv -> {
            AdminBroadcast b = inv.getArgument(0);
            b.setId(broadcastId);
            b.setCreatedAt(Instant.now());
            return b;
        });
        when(notificationRepository.saveAll(any())).thenAnswer(inv -> {
            List<Notification> items = inv.getArgument(0);
            for (Notification n : items) {
                n.setId(UUID.randomUUID());
                n.setCreatedAt(Instant.now());
            }
            return items;
        });
        when(notificationStreamService.hasActiveSubscribers(onlineUser.getId())).thenReturn(true);
        when(notificationStreamService.hasActiveSubscribers(offlineUser.getId())).thenReturn(false);
        when(notificationRepository.countByUser_EmailAndIsReadFalse(onlineUser.getEmail())).thenReturn(3L);

        realtimeService.sendBroadcast(
                AdminBroadcastRequest.builder()
                        .title("Thông báo bảo trì")
                        .body("Hệ thống cập nhật lúc 21:00.")
                        .audience(BroadcastAudience.INDIVIDUAL)
                        .sendPush(false)
                        .build(),
                "admin@hourlink.vn");

        ArgumentCaptor<NotificationResponse> respCaptor = ArgumentCaptor.forClass(NotificationResponse.class);
        verify(notificationStreamService).pushNotification(
                eq(onlineUser.getId()), respCaptor.capture(), eq(3L));
        assertEquals(NotificationType.SYSTEM_BROADCAST, respCaptor.getValue().getType());
        assertEquals("Thông báo bảo trì", respCaptor.getValue().getTitle());
        assertEquals(broadcastId, respCaptor.getValue().getReferenceId());
        verify(notificationStreamService, never()).pushNotification(
                eq(offlineUser.getId()), any(), any(Long.class));
    }

    private User user(String name, String email, UserType type) {
        User u = User.builder().fullName(name).email(email).userType(type).build();
        u.setId(UUID.randomUUID());
        return u;
    }
}
