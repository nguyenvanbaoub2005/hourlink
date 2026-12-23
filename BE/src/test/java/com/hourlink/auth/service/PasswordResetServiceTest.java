package com.hourlink.auth.service;

import com.hourlink.auth.dto.request.ForgotPasswordRequest;
import com.hourlink.auth.dto.request.ResetPasswordRequest;
import com.hourlink.auth.dto.request.VerifyOtpRequest;
import com.hourlink.auth.entity.UserVerification;
import com.hourlink.auth.enums.VerificationPurpose;
import com.hourlink.auth.repository.UserVerificationRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.service.EmailService;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock UserRepository userRepository;
    @Mock UserVerificationRepository verificationRepository;
    @Mock EmailService emailService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private final Instant fixedNow = Instant.parse("2026-12-22T01:00:00Z");
    private final Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);

    private PasswordResetService createService() {
        return new PasswordResetService(
                userRepository, verificationRepository, passwordEncoder, emailService, fixedClock);
    }

    private User activeUser(String email, String rawPassword) {
        User user = User.builder()
                .email(email)
                .fullName("Nguyễn Hữu Việt")
                .passwordHash(passwordEncoder.encode(rawPassword))
                .build();
        user.setId(UUID.randomUUID());
        return user;
    }

    @Test
    void requestPasswordReset_issuesHashedOtpAndConsumesPreviousOnes() {
        User user = activeUser("viet@hourlink.vn", "OldPass123");
        UserVerification oldVerification = UserVerification.builder()
                .user(user)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash("old-hash")
                .expiresAt(fixedNow.plus(Duration.ofMinutes(5)))
                .build();
        oldVerification.setCreatedAt(fixedNow.minusSeconds(120));

        when(userRepository.findByEmail("viet@hourlink.vn")).thenReturn(Optional.of(user));
        when(verificationRepository.findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(Optional.of(oldVerification));
        when(verificationRepository.findByUser_IdAndPurposeAndConsumedAtIsNull(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(List.of(oldVerification));

        var response = createService().requestPasswordReset(new ForgotPasswordRequest("VIET@hourlink.vn "));

        assertEquals("vi***t@hourlink.vn", response.getMaskedEmail());
        assertEquals(60, response.getCooldownSeconds());
        assertEquals(600, response.getExpiresInSeconds());
        assertNotNull(oldVerification.getConsumedAt());

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendPasswordResetOtpEmail(
                eq("viet@hourlink.vn"), eq("Nguyễn Hữu Việt"), otpCaptor.capture(), eq(10));
        String issuedOtp = otpCaptor.getValue();
        assertTrue(issuedOtp.matches("^\\d{6}$"));

        ArgumentCaptor<UserVerification> savedCaptor = ArgumentCaptor.forClass(UserVerification.class);
        verify(verificationRepository, atLeast(2)).save(savedCaptor.capture());
        UserVerification newlySaved = savedCaptor.getAllValues().get(savedCaptor.getAllValues().size() - 1);
        assertNotEquals(issuedOtp, newlySaved.getOtpCodeHash());
        assertTrue(passwordEncoder.matches(issuedOtp, newlySaved.getOtpCodeHash()));
    }

    @Test
    void requestPasswordReset_enforcesResendCooldown() {
        User user = activeUser("viet@hourlink.vn", "OldPass123");
        UserVerification recent = UserVerification.builder()
                .user(user)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash("hash")
                .expiresAt(fixedNow.plus(Duration.ofMinutes(10)))
                .build();
        recent.setCreatedAt(fixedNow.minusSeconds(20));

        when(userRepository.findByEmail("viet@hourlink.vn")).thenReturn(Optional.of(user));
        when(verificationRepository.findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(Optional.of(recent));

        AppException ex = assertThrows(
                AppException.class,
                () -> createService().requestPasswordReset(new ForgotPasswordRequest("viet@hourlink.vn")));

        assertEquals(ErrorCode.OTP_COOLDOWN_ACTIVE, ex.getErrorCode());
        verify(emailService, never()).sendPasswordResetOtpEmail(any(), any(), any(), anyInt());
    }

    @Test
    void verifyOtp_incrementsAttemptCountAndLocksOnFifthFailure() {
        User user = activeUser("viet@hourlink.vn", "OldPass123");
        UserVerification verification = UserVerification.builder()
                .user(user)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash(passwordEncoder.encode("123456"))
                .attemptCount(3)
                .expiresAt(fixedNow.plus(Duration.ofMinutes(5)))
                .build();

        when(userRepository.findByEmail("viet@hourlink.vn")).thenReturn(Optional.of(user));
        when(verificationRepository.findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(Optional.of(verification));

        PasswordResetService service = createService();

        AppException fourthFail = assertThrows(
                AppException.class,
                () -> service.verifyPasswordResetOtp(new VerifyOtpRequest("viet@hourlink.vn", "000000")));
        assertEquals(ErrorCode.OTP_INVALID, fourthFail.getErrorCode());
        assertEquals(4, verification.getAttemptCount());
        assertNull(verification.getConsumedAt());

        AppException fifthFail = assertThrows(
                AppException.class,
                () -> service.verifyPasswordResetOtp(new VerifyOtpRequest("viet@hourlink.vn", "000000")));
        assertEquals(ErrorCode.OTP_MAX_ATTEMPTS_EXCEEDED, fifthFail.getErrorCode());
        assertEquals(5, verification.getAttemptCount());
        assertNotNull(verification.getConsumedAt());
    }

    @Test
    void verifyOtpAndResetPassword_updatesPasswordSetsRevocationTimestampAndConsumesToken() {
        User user = activeUser("viet@hourlink.vn", "OldPass123");
        UserVerification verification = UserVerification.builder()
                .user(user)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash(passwordEncoder.encode("654321"))
                .attemptCount(0)
                .expiresAt(fixedNow.plus(Duration.ofMinutes(5)))
                .build();

        when(userRepository.findByEmail("viet@hourlink.vn")).thenReturn(Optional.of(user));
        when(verificationRepository.findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(Optional.of(verification));

        PasswordResetService service = createService();
        var verifyResp = service.verifyPasswordResetOtp(new VerifyOtpRequest("viet@hourlink.vn", "654321"));

        assertNotNull(verifyResp.getResetToken());
        assertNotNull(verification.getVerifiedAt());

        // Từ chối mật khẩu trùng mật khẩu cũ
        AppException sameEx = assertThrows(
                AppException.class,
                () -> service.resetPassword(new ResetPasswordRequest("viet@hourlink.vn", verifyResp.getResetToken(), "OldPass123")));
        assertEquals(ErrorCode.NEW_PASSWORD_SAME_AS_OLD, sameEx.getErrorCode());

        // Đặt lại mật khẩu mới thành công
        service.resetPassword(new ResetPasswordRequest("viet@hourlink.vn", verifyResp.getResetToken(), "NewPass456"));
        assertTrue(passwordEncoder.matches("NewPass456", user.getPasswordHash()));
        assertEquals(fixedNow, user.getPasswordChangedAt());
        assertEquals(fixedNow, verification.getConsumedAt());

        // Không cho phép dùng lại resetToken lần 2
        AppException reuseEx = assertThrows(
                AppException.class,
                () -> service.resetPassword(new ResetPasswordRequest("viet@hourlink.vn", verifyResp.getResetToken(), "AnotherPass789")));
        assertEquals(ErrorCode.RESET_TOKEN_INVALID, reuseEx.getErrorCode());
    }

    @Test
    void verifyOtp_rejectsExpiredOtp() {
        User user = activeUser("viet@hourlink.vn", "OldPass123");
        UserVerification expired = UserVerification.builder()
                .user(user)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash(passwordEncoder.encode("123456"))
                .attemptCount(0)
                .expiresAt(fixedNow.minusSeconds(1))
                .build();

        when(userRepository.findByEmail("viet@hourlink.vn")).thenReturn(Optional.of(user));
        when(verificationRepository.findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                user.getId(), VerificationPurpose.PASSWORD_RESET))
                .thenReturn(Optional.of(expired));

        AppException ex = assertThrows(
                AppException.class,
                () -> createService().verifyPasswordResetOtp(new VerifyOtpRequest("viet@hourlink.vn", "123456")));
        assertEquals(ErrorCode.OTP_INVALID, ex.getErrorCode());
    }
}
