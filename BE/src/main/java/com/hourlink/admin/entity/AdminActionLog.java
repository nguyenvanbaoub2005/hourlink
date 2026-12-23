package com.hourlink.admin.entity;

import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

/**
 * AdminActionLog — Nhật ký kiểm toán hợp nhất cho mọi thao tác quản trị trên HourLink Admin.
 */
@Entity
@Table(name = "admin_action_log")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AdminActionLog extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "admin_id")
    User admin;

    @Column(name = "admin_email", nullable = false, length = 255)
    String adminEmail;

    @Column(name = "admin_name", nullable = false, length = 150)
    String adminName;

    @Column(name = "action_type", nullable = false, length = 64)
    String actionType;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "target_type", nullable = false, length = 40)
    AdminAuditTargetType targetType;

    @Column(name = "target_id", columnDefinition = "BINARY(16)")
    UUID targetId;

    @Column(name = "target_label", length = 255)
    String targetLabel;

    @Column(name = "summary", nullable = false, length = 500)
    String summary;

    @Column(name = "details", columnDefinition = "TEXT")
    String details;
}
