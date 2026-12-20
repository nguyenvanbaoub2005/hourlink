package com.hourlink.community.entity;

import com.hourlink.common.entity.BaseEntity;
import com.hourlink.community.enums.ActivityParticipantStatus;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * ActivityParticipant — Bản ghi đăng ký tham gia hoạt động (US-36, US-37).
 *
 * <p>Mỗi bản ghi tương ứng 1 user đăng ký 1 hoạt động.
 * Khi tổ chức xác nhận, status chuyển CONFIRMED và hệ thống cộng TC.
 */
@Entity
@Table(
    name = "activity_participant",
    uniqueConstraints = @UniqueConstraint(
        columnNames = {"activity_id", "user_id"},
        name = "uq_activity_user"
    )
)
@Getter @Setter @Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class ActivityParticipant extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "activity_id", nullable = false)
    CommunityActivity activity;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    User user;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20, columnDefinition = "VARCHAR(20)")
    @Builder.Default
    ActivityParticipantStatus status = ActivityParticipantStatus.REGISTERED;

    /** Số giờ đóng góp thực tế (tổ chức nhập khi xác nhận) */
    @Column(name = "actual_hours")
    Double actualHours;

    /** Ghi chú của tổ chức khi xác nhận */
    @Column(name = "confirm_note", length = 500)
    String confirmNote;

    @Column(name = "confirmed_at")
    java.time.Instant confirmedAt;

    /** Đánh dấu đã nhận Time Credit chưa (tránh cộng 2 lần) */
    @Column(name = "credit_awarded", nullable = false)
    @Builder.Default
    Boolean creditAwarded = false;

    /** Ghi chú do người tham gia gửi kèm ảnh minh chứng. */
    @Column(name = "evidence_note", length = 500)
    String evidenceNote;

    @Column(name = "evidence_submitted_at")
    Instant evidenceSubmittedAt;

    @OneToMany(mappedBy = "participant", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    @Builder.Default
    List<ActivityEvidence> evidence = new ArrayList<>();
}
