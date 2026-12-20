package com.hourlink.notification.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.notification.dto.request.PushTokenRequest;
import com.hourlink.notification.entity.UserPushToken;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.UserPushTokenRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * ExpoPushService — Quản lý Expo Push Token theo thiết bị và gửi thông báo đẩy thật
 * qua Expo Push API (https://exp.host/--/api/v2/push/send).
 *
 * <p>Thiết kế fail-soft: lỗi mạng hoặc thiết bị chưa đăng ký không bao giờ làm hỏng
 * giao dịch nghiệp vụ chính. Token lỗi {@code DeviceNotRegistered} sẽ tự động được dọn sạch.</p>
 */
@Slf4j
@Service
public class ExpoPushService {

    private static final Set<String> ALLOWED_PLATFORMS = Set.of("IOS", "ANDROID", "WEB");

    private final UserPushTokenRepository pushTokenRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final boolean enabled;
    private final String expoPushUrl;

    @Autowired
    public ExpoPushService(
            UserPushTokenRepository pushTokenRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper,
            @Value("${push.expo.enabled:true}") boolean enabled,
            @Value("${push.expo.url:https://exp.host/--/api/v2/push/send}") String expoPushUrl
    ) {
        this(
                pushTokenRepository,
                userRepository,
                objectMapper,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build(),
                enabled,
                expoPushUrl
        );
    }

    ExpoPushService(
            UserPushTokenRepository pushTokenRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper,
            HttpClient httpClient,
            boolean enabled,
            String expoPushUrl
    ) {
        this.pushTokenRepository = pushTokenRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
        this.enabled = enabled;
        this.expoPushUrl = expoPushUrl;
    }

    /** Kiểm tra định dạng Expo Push Token hợp lệ. */
    public static boolean isValidExpoPushToken(String token) {
        if (token == null) return false;
        String trimmed = token.trim();
        return (trimmed.startsWith("ExponentPushToken[") || trimmed.startsWith("ExpoPushToken["))
                && trimmed.endsWith("]")
                && trimmed.length() > 20;
    }

    /** Đăng ký hoặc cập nhật Expo Push Token cho người dùng hiện tại. */
    @Transactional
    public void registerToken(PushTokenRequest request) {
        String cleanToken = request.getToken() != null ? request.getToken().trim() : "";
        if (!isValidExpoPushToken(cleanToken)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Expo Push Token không đúng định dạng");
        }

        String platform = request.getPlatform() != null
                ? request.getPlatform().trim().toUpperCase(Locale.ROOT)
                : "ANDROID";
        if (!ALLOWED_PLATFORMS.contains(platform)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Nền tảng thiết bị không hợp lệ");
        }

        String email = SecurityUtil.getCurrentUserEmail();
        User currentUser = userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));

        String deviceName = request.getDeviceName() != null ? request.getDeviceName().trim() : null;
        if (deviceName != null && deviceName.isEmpty()) {
            deviceName = null;
        }

        UserPushToken entity = pushTokenRepository.findByToken(cleanToken)
                .orElseGet(() -> UserPushToken.builder().token(cleanToken).build());
        entity.setUser(currentUser);
        entity.setPlatform(platform);
        entity.setDeviceName(deviceName);
        entity.setLastActiveAt(Instant.now());

        pushTokenRepository.save(entity);
        log.info("Registered Expo push token ({}) for user {}", platform, email);
    }

    /** Hủy đăng ký push token khi người dùng đăng xuất khỏi thiết bị. */
    @Transactional
    public void unregisterToken(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        String email = SecurityUtil.getCurrentUserEmail();
        pushTokenRepository.deleteByTokenAndUser_Email(token.trim(), email);
        log.info("Unregistered Expo push token for user {}", email);
    }

    /** Gửi thông báo đẩy bất đồng bộ tới toàn bộ thiết bị đang hoạt động của user. */
    @Async
    public void sendPushToUser(UUID userId, NotificationType type, String title, String body, UUID referenceId) {
        sendPushToUserSync(userId, type, title, body, referenceId);
    }

    void sendPushToUserSync(UUID userId, NotificationType type, String title, String body, UUID referenceId) {
        if (!enabled || userId == null) {
            return;
        }

        List<UserPushToken> tokens = pushTokenRepository.findAllByUser_Id(userId);
        if (tokens.isEmpty()) {
            return;
        }

        List<UserPushToken> validTokens = tokens.stream()
                .filter(t -> isValidExpoPushToken(t.getToken()))
                .toList();
        if (validTokens.isEmpty()) {
            return;
        }

        List<Map<String, Object>> messages = new ArrayList<>(validTokens.size());
        for (UserPushToken tokenEntity : validTokens) {
            Map<String, Object> data = new LinkedHashMap<>();
            if (type != null) {
                data.put("type", type.name());
            }
            if (referenceId != null) {
                data.put("referenceId", referenceId.toString());
            }

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("to", tokenEntity.getToken());
            payload.put("title", title);
            payload.put("body", body);
            payload.put("sound", "default");
            payload.put("priority", "high");
            payload.put("channelId", "hourlink-reminders");
            payload.put("data", data);
            messages.add(payload);
        }

        try {
            String requestBody = objectMapper.writeValueAsString(messages);
            HttpRequest httpRequest = HttpRequest.newBuilder()
                    .uri(URI.create(expoPushUrl))
                    .timeout(Duration.ofSeconds(8))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                    .build();

            HttpResponse<String> response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                cleanupInvalidTokensFromResponse(validTokens, response.body());
            } else {
                log.warn("Expo Push API trả mã {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception ex) {
            log.warn("Không thể gửi Expo Push cho user {}: {}", userId, ex.getMessage());
        }
    }

    private void cleanupInvalidTokensFromResponse(List<UserPushToken> sentTokens, String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return;
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            JsonNode dataNode = root.path("data");
            if (!dataNode.isArray()) {
                return;
            }
            for (int i = 0; i < dataNode.size() && i < sentTokens.size(); i++) {
                JsonNode ticket = dataNode.get(i);
                if ("error".equalsIgnoreCase(ticket.path("status").asText())) {
                    String errCode = ticket.path("details").path("error").asText();
                    if ("DeviceNotRegistered".equals(errCode)) {
                        String staleToken = sentTokens.get(i).getToken();
                        pushTokenRepository.deleteByToken(staleToken);
                        log.info("Removed stale Expo push token (DeviceNotRegistered)");
                    }
                }
            }
        } catch (Exception ex) {
            log.debug("Không phân tích được phản hồi Expo Push: {}", ex.getMessage());
        }
    }
}
