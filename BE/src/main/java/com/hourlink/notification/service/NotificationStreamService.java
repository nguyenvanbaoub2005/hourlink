package com.hourlink.notification.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.dto.response.NotificationStreamEvent;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * NotificationStreamService — Quản lý kết nối Server-Sent Events (SSE) đẩy thông báo
 * thời gian thực cho từng người dùng đang mở app (Web + Mobile Expo Go).
 *
 * <p>Không đặt {@code @Transactional} tại đây để tránh giữ kết nối DB suốt vòng đời SSE.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationStreamService {

    public static final long STREAM_TIMEOUT_MS = 30 * 60 * 1000L; // 30 phút
    public static final int MAX_EMITTERS_PER_USER = 5;

    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByUser =
            new ConcurrentHashMap<>();

    protected SseEmitter createEmitter(long timeoutMs) {
        return new SseEmitter(timeoutMs);
    }

    public SseEmitter subscribe(UUID userId, long initialUnreadCount) {
        SseEmitter emitter = createEmitter(STREAM_TIMEOUT_MS);
        SseEmitter evicted = null;

        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.computeIfAbsent(
                userId, k -> new CopyOnWriteArrayList<>());
        synchronized (list) {
            while (list.size() >= MAX_EMITTERS_PER_USER) {
                evicted = list.remove(0);
            }
            list.add(emitter);
        }

        if (evicted != null) {
            safeComplete(evicted);
        }

        emitter.onCompletion(() -> removeEmitter(userId, emitter));
        emitter.onTimeout(() -> {
            removeEmitter(userId, emitter);
            safeComplete(emitter);
        });
        emitter.onError(ex -> removeEmitter(userId, emitter));

        sendJsonEvent(userId, emitter, "connected", Map.of(
                "unreadCount", Math.max(0L, initialUnreadCount),
                "connectedAt", Instant.now().toString()
        ));

        return emitter;
    }

    public boolean hasActiveSubscribers(UUID userId) {
        if (userId == null) {
            return false;
        }
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        return list != null && !list.isEmpty();
    }

    public int getActiveConnectionCount() {
        return emittersByUser.values().stream().mapToInt(CopyOnWriteArrayList::size).sum();
    }

    public void pushNotification(UUID userId, NotificationResponse notification, long unreadCount) {
        if (userId == null || notification == null) {
            return;
        }
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) {
            return;
        }
        NotificationStreamEvent event = new NotificationStreamEvent(notification, Math.max(0L, unreadCount));
        for (SseEmitter emitter : list) {
            sendJsonEvent(userId, emitter, "notification", event);
        }
    }

    public void pushUnreadCount(UUID userId, long unreadCount) {
        if (userId == null) {
            return;
        }
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) {
            return;
        }
        Map<String, Object> payload = Map.of("unreadCount", Math.max(0L, unreadCount));
        for (SseEmitter emitter : list) {
            sendJsonEvent(userId, emitter, "unread_count", payload);
        }
    }

    @Scheduled(fixedDelayString = "${notification.sse.heartbeat-ms:25000}")
    public void sendHeartbeats() {
        if (emittersByUser.isEmpty()) {
            return;
        }
        Map<String, Object> payload = Map.of("ts", Instant.now().toString());
        emittersByUser.forEach((userId, list) -> {
            for (SseEmitter emitter : list) {
                sendJsonEvent(userId, emitter, "heartbeat", payload);
            }
        });
    }

    @PreDestroy
    public void shutdown() {
        emittersByUser.forEach((userId, list) -> {
            for (SseEmitter emitter : list) {
                safeComplete(emitter);
            }
        });
        emittersByUser.clear();
    }

    private void sendJsonEvent(UUID userId, SseEmitter emitter, String eventName, Object payload) {
        String json;
        try {
            json = objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            log.warn("Không thể serialize SSE event '{}' cho user {}: {}", eventName, userId, e.getMessage());
            return;
        }

        try {
            emitter.send(SseEmitter.event().name(eventName).data(json));
        } catch (IOException | IllegalStateException e) {
            removeEmitter(userId, emitter);
            safeComplete(emitter);
        }
    }

    private void removeEmitter(UUID userId, SseEmitter emitter) {
        emittersByUser.computeIfPresent(userId, (key, list) -> {
            list.remove(emitter);
            return list.isEmpty() ? null : list;
        });
    }

    private static void safeComplete(SseEmitter emitter) {
        try {
            emitter.complete();
        } catch (Exception ignored) {
            // Kết nối đã đóng từ phía client
        }
    }
}
