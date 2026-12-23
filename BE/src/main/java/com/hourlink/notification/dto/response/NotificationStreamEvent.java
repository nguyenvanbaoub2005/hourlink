package com.hourlink.notification.dto.response;

/**
 * NotificationStreamEvent — Payload JSON gửi qua SSE event {@code notification}.
 */
public record NotificationStreamEvent(
        NotificationResponse notification,
        long unreadCount
) {
}
