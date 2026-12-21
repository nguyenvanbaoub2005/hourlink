package com.hourlink.admin.entity;

import com.hourlink.admin.enums.BroadcastAudience;
import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * AdminBroadcast — Lịch sử các đợt gửi thông báo toàn hệ thống từ Quản trị viên.
 */
@Entity
@Table(name = "admin_broadcast")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdminBroadcast extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "admin_id")
    User admin;

    @Column(name = "admin_email", nullable = false, length = 255)
    String adminEmail;

    @Column(name = "admin_name", nullable = false, length = 150)
    String adminName;

    @Column(name = "title", nullable = false, length = 200)
    String title;

    @Column(name = "body", nullable = false, columnDefinition = "TEXT")
    String body;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "audience", nullable = false, length = 32)
    BroadcastAudience audience;

    @Column(name = "send_push", nullable = false)
    boolean sendPush;

    @Column(name = "recipient_count", nullable = false)
    int recipientCount;

    @Column(name = "push_queued_count", nullable = false)
    int pushQueuedCount;
}
