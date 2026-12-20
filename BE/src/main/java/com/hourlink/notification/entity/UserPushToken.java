package com.hourlink.notification.entity;

import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;

/**
 * UserPushToken — Lưu Expo Push Token theo từng thiết bị của người dùng.
 * Một người dùng có thể đăng nhập trên nhiều thiết bị (iOS / Android).
 */
@Entity
@Table(name = "user_push_tokens", indexes = {
        @Index(name = "idx_user_push_token_user", columnList = "user_id"),
        @Index(name = "idx_user_push_token_value", columnList = "token", unique = true)
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserPushToken extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    User user;

    @Column(name = "token", nullable = false, unique = true, length = 255)
    String token;

    /** Nền tảng thiết bị: IOS | ANDROID | WEB */
    @Column(name = "platform", nullable = false, length = 20)
    String platform;

    @Column(name = "device_name", length = 120)
    String deviceName;

    @Column(name = "last_active_at", nullable = false)
    Instant lastActiveAt;
}
