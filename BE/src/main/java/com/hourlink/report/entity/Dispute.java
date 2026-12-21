package com.hourlink.report.entity;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.common.entity.BaseEntity;
import com.hourlink.report.enums.DisputeResolutionType;
import com.hourlink.report.enums.DisputeStatus;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * Dispute — Hồ sơ tranh chấp của một lịch hẹn ở trạng thái DISPUTED và kết quả phân xử từ Quản trị viên.
 */
@Entity
@Table(name = "dispute", indexes = {
        @Index(name = "idx_dispute_status_created", columnList = "status,created_at")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class Dispute extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "appointment_id", nullable = false, unique = true)
    Appointment appointment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "opened_by", nullable = false)
    User openedBy;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    String reason;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "status", nullable = false, length = 20, columnDefinition = "VARCHAR(20)")
    DisputeStatus status = DisputeStatus.OPEN;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "resolution_type", length = 30, columnDefinition = "VARCHAR(30)")
    DisputeResolutionType resolutionType;

    @Column(name = "refund_amount")
    Double refundAmount;

    @Column(name = "provider_payout_amount")
    Double providerPayoutAmount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "resolved_by")
    User resolvedBy;

    @Column(name = "resolution_note", columnDefinition = "TEXT")
    String resolutionNote;

    @Column(name = "resolved_at")
    Instant resolvedAt;
}
