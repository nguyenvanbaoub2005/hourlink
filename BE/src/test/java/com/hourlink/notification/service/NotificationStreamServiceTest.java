package com.hourlink.notification.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.enums.NotificationType;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

class NotificationStreamServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @Test
    void subscribe_sendsConnectedEventAndTracksActiveCount() throws IOException {
        SseEmitter mockEmitter = mock(SseEmitter.class);
        NotificationStreamService service = new NotificationStreamService(objectMapper) {
            @Override
            protected SseEmitter createEmitter(long timeoutMs) {
                return mockEmitter;
            }
        };

        UUID userId = UUID.randomUUID();
        service.subscribe(userId, 3);

        assertTrue(service.hasActiveSubscribers(userId));
        assertEquals(1, service.getActiveConnectionCount());
        verify(mockEmitter, times(1)).send(any(SseEmitter.SseEventBuilder.class));
    }

    @Test
    void subscribe_evictsOldestEmitterWhenExceedingMaxPerUser() {
        List<SseEmitter> created = new ArrayList<>();
        NotificationStreamService service = new NotificationStreamService(objectMapper) {
            @Override
            protected SseEmitter createEmitter(long timeoutMs) {
                SseEmitter em = mock(SseEmitter.class);
                created.add(em);
                return em;
            }
        };

        UUID userId = UUID.randomUUID();
        for (int i = 0; i < NotificationStreamService.MAX_EMITTERS_PER_USER + 1; i++) {
            service.subscribe(userId, i);
        }

        assertEquals(NotificationStreamService.MAX_EMITTERS_PER_USER, service.getActiveConnectionCount());
        verify(created.get(0), times(1)).complete();
    }

    @Test
    void pushNotificationAndHeartbeat_removeBrokenEmitterSafely() throws IOException {
        SseEmitter broken = mock(SseEmitter.class);
        SseEmitter healthy = mock(SseEmitter.class);
        List<SseEmitter> queue = new ArrayList<>(List.of(broken, healthy));

        NotificationStreamService service = new NotificationStreamService(objectMapper) {
            @Override
            protected SseEmitter createEmitter(long timeoutMs) {
                return queue.remove(0);
            }
        };

        UUID userId = UUID.randomUUID();
        service.subscribe(userId, 1);
        service.subscribe(userId, 1);

        doThrow(new IOException("Client disconnected")).when(broken).send(any(SseEmitter.SseEventBuilder.class));

        NotificationResponse notif = NotificationResponse.builder()
                .id(UUID.randomUUID())
                .type(NotificationType.ASSIGNMENT_GRADED)
                .title("Đã chấm bài")
                .body("Điểm: 9.0/10")
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        service.pushNotification(userId, notif, 2);
        assertEquals(1, service.getActiveConnectionCount());
        verify(broken).complete();

        service.pushUnreadCount(userId, 0);
        service.sendHeartbeats();
        service.shutdown();
        assertFalse(service.hasActiveSubscribers(userId));
        assertEquals(0, service.getActiveConnectionCount());
    }
}
