package com.hourlink.notification.controller;

import com.hourlink.common.response.ApiResponse;
import com.hourlink.notification.dto.request.PushTokenRequest;
import com.hourlink.notification.dto.response.NotificationResponse;
import com.hourlink.notification.service.ExpoPushService;
import com.hourlink.notification.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * NotificationController — REST endpoints cho hệ thống thông báo HourLink.
 * Base URL: /notifications
 */
@Tag(name = "Notification Management", description = "Quản lý thông báo trong app")
@RestController
@RequestMapping("/notifications")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class NotificationController {

    NotificationService notificationService;
    ExpoPushService expoPushService;

    @Operation(summary = "Danh sách thông báo của tôi")
    @GetMapping
    public ApiResponse<List<NotificationResponse>> getMyNotifications() {
        return ApiResponse.success(notificationService.getMyNotifications());
    }

    @Operation(summary = "Số thông báo chưa đọc")
    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> getUnreadCount() {
        return ApiResponse.success(Map.of("count", notificationService.getUnreadCount()));
    }

    @Operation(summary = "Luồng thông báo thời gian thực (SSE)")
    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamNotifications(HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Accel-Buffering", "no");
        return notificationService.subscribeMyNotifications();
    }

    @Operation(summary = "Đánh dấu một thông báo đã đọc")
    @PutMapping("/{id}/read")
    public ApiResponse<NotificationResponse> markRead(@PathVariable UUID id) {
        return ApiResponse.success(notificationService.markRead(id));
    }

    @Operation(summary = "Đánh dấu tất cả thông báo đã đọc")
    @PutMapping("/read-all")
    public ApiResponse<Void> markAllRead() {
        notificationService.markAllRead();
        return ApiResponse.success(null);
    }

    @Operation(summary = "Đăng ký Expo Push Token cho thiết bị hiện tại")
    @PostMapping("/push-token")
    public ApiResponse<Void> registerPushToken(@Valid @RequestBody PushTokenRequest request) {
        expoPushService.registerToken(request);
        return ApiResponse.success(null);
    }

    @Operation(summary = "Hủy đăng ký Expo Push Token khi đăng xuất")
    @DeleteMapping("/push-token")
    public ApiResponse<Void> unregisterPushToken(@RequestParam String token) {
        expoPushService.unregisterToken(token);
        return ApiResponse.success(null);
    }
}
