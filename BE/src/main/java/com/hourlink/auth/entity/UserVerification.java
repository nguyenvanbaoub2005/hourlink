package com.hourlink.auth.entity;

import com.hourlink.auth.enums.VerificationChannel;
import com.hourlink.auth.enums.VerificationPurpose;
import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * UserVerification — Lưu OTP đã băm và reset token ngắn hạn cho xác minh email / đặt lại mật khẩu.
 */
@Entity
@Table(name = "user_verification", indexes = {
        @Index(name = "idx_user_verification_user_purpose", columnList = "user_id, purpose, created_at")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserVerification extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    User user;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "channel", nullable = false, length = 20, columnDefinition = "VARCHAR(20)")
    VerificationChannel channel;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "purpose", nullable = false, length = 30, columnDefinition = "VARCHAR(30)")
    VerificationPurpose purpose;

    @Column(name = "otp_code_hash", nullable = false, length = 255)
    String otpCodeHash;

    @Column(name = "reset_token_hash", length = 255)
    String resetTokenHash;

    @Column(name = "attempt_count", nullable = false)
    @Builder.Default
    int attemptCount = 0;

    @Column(name = "expires_at", nullable = false)
    Instant expiresAt;

    @Column(name = "reset_token_expires_at")
    Instant resetTokenExpiresAt;

    @Column(name = "verified_at")
    Instant verifiedAt;

    @Column(name = "consumed_at")
    Instant consumedAt;
}
