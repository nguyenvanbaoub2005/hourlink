package com.hourlink.auth.service;

import com.hourlink.auth.dto.request.ForgotPasswordRequest;
import com.hourlink.auth.dto.request.ResetPasswordRequest;
import com.hourlink.auth.dto.request.VerifyOtpRequest;
import com.hourlink.auth.dto.response.ForgotPasswordResponse;
import com.hourlink.auth.dto.response.VerifyOtpResponse;
import com.hourlink.auth.entity.UserVerification;
import com.hourlink.auth.enums.VerificationChannel;
import com.hourlink.auth.enums.VerificationPurpose;
import com.hourlink.auth.repository.UserVerificationRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.service.EmailService;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

/**
 * PasswordResetService — Xử lý luồng Quên mật khẩu qua OTP email 6 chữ số:
 * <ol>
 *   <li>Gửi OTP (lưu hash BCrypt, TTL 10 phút, cooldown gửi lại 60 giây).</li>
 *   <li>Xác minh OTP (giới hạn 5 lần sai, trả resetToken ngắn hạn dùng 1 lần).</li>
 *   <li>Đặt lại mật khẩu mới và cập nhật {@code passwordChangedAt} để thu hồi mọi JWT cũ.</li>
 * </ol>
 */
@Slf4j
@Service
public class PasswordResetService {

    static final int OTP_EXPIRY_MINUTES = 10;
    static final int RESEND_COOLDOWN_SECONDS = 60;
    static final int MAX_VERIFY_ATTEMPTS = 5;
    static final int RESET_TOKEN_EXPIRY_MINUTES = 15;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final UserVerificationRepository verificationRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final Clock clock;

    @Autowired
    public PasswordResetService(
            UserRepository userRepository,
            UserVerificationRepository verificationRepository,
            PasswordEncoder passwordEncoder,
            EmailService emailService) {
        this(userRepository, verificationRepository, passwordEncoder, emailService, Clock.systemUTC());
    }

    PasswordResetService(
            UserRepository userRepository,
            UserVerificationRepository verificationRepository,
            PasswordEncoder passwordEncoder,
            EmailService emailService,
            Clock clock) {
        this.userRepository = userRepository;
        this.verificationRepository = verificationRepository;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
        this.clock = clock;
    }

    @Transactional
    public ForgotPasswordResponse requestPasswordReset(ForgotPasswordRequest request) {
        String email = normalizeEmail(request.getEmail());
        User user = findActiveUserByEmail(email);
        Instant now = clock.instant();

        verificationRepository
                .findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                        user.getId(), VerificationPurpose.PASSWORD_RESET)
                .ifPresent(latest -> {
                    if (latest.getConsumedAt() == null && latest.getCreatedAt() != null) {
                        long elapsedSeconds = Duration.between(latest.getCreatedAt(), now).getSeconds();
                        if (elapsedSeconds >= 0 && elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
                            long remaining = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
                            throw new AppException(
                                    ErrorCode.OTP_COOLDOWN_ACTIVE,
                                    "Vui lòng chờ " + remaining + " giây trước khi yêu cầu gửi lại mã OTP");
                        }
                    }
                });

        // Vô hiệu hóa các mã OTP cũ chưa sử dụng
        List<UserVerification> activeVerifications = verificationRepository
                .findByUser_IdAndPurposeAndConsumedAtIsNull(user.getId(), VerificationPurpose.PASSWORD_RESET);
        for (UserVerification existing : activeVerifications) {
            existing.setConsumedAt(now);
            verificationRepository.save(existing);
        }

        String otpCode = generateSixDigitOtp();
        UserVerification verification = UserVerification.builder()
                .user(user)
                .channel(VerificationChannel.EMAIL)
                .purpose(VerificationPurpose.PASSWORD_RESET)
                .otpCodeHash(passwordEncoder.encode(otpCode))
                .attemptCount(0)
                .expiresAt(now.plus(Duration.ofMinutes(OTP_EXPIRY_MINUTES)))
                .build();
        verificationRepository.save(verification);

        emailService.sendPasswordResetOtpEmail(
                user.getEmail(), user.getFullName(), otpCode, OTP_EXPIRY_MINUTES);
        log.info("Password reset OTP issued for user {}", user.getEmail());

        return ForgotPasswordResponse.builder()
                .maskedEmail(maskEmail(user.getEmail()))
                .cooldownSeconds(RESEND_COOLDOWN_SECONDS)
                .expiresInSeconds(OTP_EXPIRY_MINUTES * 60)
                .build();
    }

    /**
     * Dùng {@code noRollbackFor = AppException.class} để đảm bảo số lần nhập sai ({@code attemptCount})
     * được lưu thật xuống DB khi ném lỗi OTP không hợp lệ.
     */
    @Transactional(noRollbackFor = AppException.class)
    public VerifyOtpResponse verifyPasswordResetOtp(VerifyOtpRequest request) {
        String email = normalizeEmail(request.getEmail());
        User user = findActiveUserByEmail(email);
        Instant now = clock.instant();

        UserVerification verification = verificationRepository
                .findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                        user.getId(), VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> new AppException(ErrorCode.OTP_INVALID));

        if (verification.getConsumedAt() != null
                || verification.getVerifiedAt() != null
                || !now.isBefore(verification.getExpiresAt())) {
            throw new AppException(ErrorCode.OTP_INVALID);
        }

        if (verification.getAttemptCount() >= MAX_VERIFY_ATTEMPTS) {
            verification.setConsumedAt(now);
            verificationRepository.save(verification);
            throw new AppException(ErrorCode.OTP_MAX_ATTEMPTS_EXCEEDED);
        }

        String submittedOtp = request.getOtp().trim();
        if (!passwordEncoder.matches(submittedOtp, verification.getOtpCodeHash())) {
            int nextAttempts = verification.getAttemptCount() + 1;
            verification.setAttemptCount(nextAttempts);
            if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
                verification.setConsumedAt(now);
                verificationRepository.save(verification);
                throw new AppException(ErrorCode.OTP_MAX_ATTEMPTS_EXCEEDED);
            }
            verificationRepository.save(verification);
            int remaining = MAX_VERIFY_ATTEMPTS - nextAttempts;
            throw new AppException(
                    ErrorCode.OTP_INVALID,
                    "Mã OTP không đúng. Bạn còn " + remaining + " lần thử");
        }

        String resetToken = generateResetToken();
        verification.setVerifiedAt(now);
        verification.setResetTokenHash(passwordEncoder.encode(resetToken));
        verification.setResetTokenExpiresAt(now.plus(Duration.ofMinutes(RESET_TOKEN_EXPIRY_MINUTES)));
        verificationRepository.save(verification);

        return VerifyOtpResponse.builder()
                .resetToken(resetToken)
                .expiresInSeconds(RESET_TOKEN_EXPIRY_MINUTES * 60)
                .build();
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String email = normalizeEmail(request.getEmail());
        String newPassword = request.getNewPassword();
        if (newPassword == null || newPassword.chars().anyMatch(Character::isWhitespace)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Mật khẩu mới không được chứa khoảng trắng");
        }

        User user = findActiveUserByEmail(email);
        Instant now = clock.instant();

        UserVerification verification = verificationRepository
                .findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
                        user.getId(), VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> new AppException(ErrorCode.RESET_TOKEN_INVALID));

        if (verification.getVerifiedAt() == null
                || verification.getConsumedAt() != null
                || verification.getResetTokenHash() == null
                || verification.getResetTokenExpiresAt() == null
                || !now.isBefore(verification.getResetTokenExpiresAt())
                || !passwordEncoder.matches(request.getResetToken().trim(), verification.getResetTokenHash())) {
            throw new AppException(ErrorCode.RESET_TOKEN_INVALID);
        }

        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new AppException(ErrorCode.NEW_PASSWORD_SAME_AS_OLD);
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setPasswordChangedAt(now);
        userRepository.save(user);

        verification.setConsumedAt(now);
        verificationRepository.save(verification);
        log.info("Password reset completed and prior JWTs revoked for user {}", user.getEmail());
    }

    private User findActiveUserByEmail(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
        if (user.isDeleted()) {
            throw new AppException(ErrorCode.ACCOUNT_DELETED);
        }
        if (user.isLocked()) {
            throw new AppException(ErrorCode.ACCOUNT_LOCKED);
        }
        return user;
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String generateSixDigitOtp() {
        return String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
    }

    private static String generateResetToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String maskEmail(String email) {
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            return email;
        }
        String local = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (local.length() <= 2) {
            return local.charAt(0) + "***" + domain;
        }
        return local.substring(0, 2) + "***" + local.charAt(local.length() - 1) + domain;
    }
}
