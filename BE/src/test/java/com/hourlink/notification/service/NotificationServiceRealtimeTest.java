package com.hourlink.notification.service;

import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.entity.Notification;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.NotificationRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceRealtimeTest {

    @Mock NotificationRepository notificationRepository;
    @Mock ExpoPushService expoPushService;
    @Mock NotificationStreamService notificationStreamService;
    @Mock UserRepository userRepository;

    NotificationService service;

    @BeforeEach
    void setUp() {
        service = new NotificationService(
                notificationRepository, expoPushService, notificationStreamService, userRepository);
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void createNotification_pushesRealtimeEventWhenUserHasSubscribers() {
        User user = user("khoa@hourlink.vn");
        UUID refId = UUID.randomUUID();
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(UUID.randomUUID());
            n.setCreatedAt(Instant.now());
            return n;
        });
        when(notificationStreamService.hasActiveSubscribers(user.getId())).thenReturn(true);
        when(notificationRepository.countByUser_EmailAndIsReadFalse(user.getEmail())).thenReturn(4L);

        service.createNotification(user, NotificationType.APPOINTMENT_DISPUTE_RESOLVED,
                "Tranh chấp đã được phân xử", "Bạn được hoàn 0.75 TC", refId);

        verify(notificationStreamService).pushNotification(
                eq(user.getId()), any(NotificationResponse.class), eq(4L));
    }

    @Test
    void markRead_pushesUpdatedUnreadCountWhenSubscribed() {
        User user = user("khoa@hourlink.vn");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getEmail(), null, List.of()));
        Notification notif = Notification.builder()
                .user(user).type(NotificationType.SYSTEM_BROADCAST)
                .title("T").body("B").isRead(false).build();
        notif.setId(UUID.randomUUID());

        when(notificationRepository.findById(notif.getId())).thenReturn(Optional.of(notif));
        when(notificationRepository.save(notif)).thenReturn(notif);
        when(notificationStreamService.hasActiveSubscribers(user.getId())).thenReturn(true);
        when(notificationRepository.countByUser_EmailAndIsReadFalse(user.getEmail())).thenReturn(1L);

        service.markRead(notif.getId());

        verify(notificationStreamService).pushUnreadCount(user.getId(), 1L);
    }

    @Test
    void markAllRead_pushesZeroUnreadCountWhenSubscribed() {
        User user = user("khoa@hourlink.vn");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getEmail(), null, List.of()));
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(notificationStreamService.hasActiveSubscribers(user.getId())).thenReturn(true);

        service.markAllRead();

        verify(notificationRepository).markAllReadByEmail(user.getEmail());
        verify(notificationStreamService).pushUnreadCount(user.getId(), 0L);
    }

    private User user(String email) {
        User u = User.builder().email(email).fullName("Khoa").passwordHash("h").build();
        u.setId(UUID.randomUUID());
        return u;
    }
}
