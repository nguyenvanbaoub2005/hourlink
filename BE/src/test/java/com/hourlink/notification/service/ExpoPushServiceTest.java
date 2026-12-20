package com.hourlink.notification.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.notification.dto.request.PushTokenRequest;
import com.hourlink.notification.entity.UserPushToken;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.repository.UserPushTokenRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ExpoPushServiceTest {

    @Mock
    private UserPushTokenRepository pushTokenRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private HttpClient httpClient;

    @Mock
    private HttpResponse<String> httpResponse;

    private ExpoPushService expoPushService;
    private User user;

    @BeforeEach
    void setUp() {
        expoPushService = new ExpoPushService(
                pushTokenRepository,
                userRepository,
                new ObjectMapper(),
                httpClient,
                true,
                "https://exp.host/--/api/v2/push/send"
        );

        user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("user@hourlink.vn");
        user.setFullName("Nguyễn Văn Bảo");

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("user@hourlink.vn", "n/a", List.of())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void rejectsInvalidExpoTokenFormat() {
        PushTokenRequest req = PushTokenRequest.builder()
                .token("invalid-random-token")
                .platform("IOS")
                .build();

        AppException ex = assertThrows(AppException.class, () -> expoPushService.registerToken(req));
        assertEquals(ErrorCode.INVALID_REQUEST, ex.getErrorCode());
        verify(pushTokenRepository, never()).save(any());
    }

    @Test
    void registersAndUpsertsValidExpoPushToken() {
        String validToken = "ExponentPushToken[abc1234567890XYZ]";
        when(userRepository.findByEmail("user@hourlink.vn")).thenReturn(Optional.of(user));
        when(pushTokenRepository.findByToken(validToken)).thenReturn(Optional.empty());

        expoPushService.registerToken(PushTokenRequest.builder()
                .token(validToken)
                .platform("ios")
                .deviceName("iPhone 15")
                .build());

        ArgumentCaptor<UserPushToken> captor = ArgumentCaptor.forClass(UserPushToken.class);
        verify(pushTokenRepository).save(captor.capture());
        assertEquals(validToken, captor.getValue().getToken());
        assertEquals("IOS", captor.getValue().getPlatform());
        assertEquals("iPhone 15", captor.getValue().getDeviceName());
        assertEquals(user, captor.getValue().getUser());
    }

    @Test
    @SuppressWarnings("unchecked")
    void sendsPushAndRemovesDeviceNotRegisteredToken() throws Exception {
        String activeToken = "ExponentPushToken[activeToken123456]";
        String staleToken = "ExpoPushToken[staleToken123456789]";

        UserPushToken t1 = UserPushToken.builder()
                .user(user).token(activeToken).platform("IOS").lastActiveAt(Instant.now()).build();
        UserPushToken t2 = UserPushToken.builder()
                .user(user).token(staleToken).platform("ANDROID").lastActiveAt(Instant.now()).build();

        when(pushTokenRepository.findAllByUser_Id(user.getId())).thenReturn(List.of(t1, t2));
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn("""
                {
                  "data": [
                    {"status": "ok", "id": "ticket-1"},
                    {"status": "error", "message": "not registered", "details": {"error": "DeviceNotRegistered"}}
                  ]
                }
                """);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenReturn(httpResponse);

        expoPushService.sendPushToUserSync(
                user.getId(),
                NotificationType.ASSIGNMENT_DUE_SOON,
                "Nhắc hạn bài tập",
                "Còn 2 giờ nữa đến hạn nộp",
                UUID.randomUUID()
        );

        verify(httpClient, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        verify(pushTokenRepository, times(1)).deleteByToken(staleToken);
        verify(pushTokenRepository, never()).deleteByToken(activeToken);
    }

    @Test
    @SuppressWarnings("unchecked")
    void failsSoftWhenExpoPushNetworkFails() throws Exception {
        String activeToken = "ExponentPushToken[activeToken123456]";
        UserPushToken t1 = UserPushToken.builder()
                .user(user).token(activeToken).platform("IOS").lastActiveAt(Instant.now()).build();

        when(pushTokenRepository.findAllByUser_Id(user.getId())).thenReturn(List.of(t1));
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("Connection timeout"));

        assertDoesNotThrow(() -> expoPushService.sendPushToUserSync(
                user.getId(),
                NotificationType.ASSIGNMENT_OVERDUE,
                "Bài tập quá hạn",
                "Đã quá hạn nộp",
                UUID.randomUUID()
        ));
    }
}
