package com.hourlink.assignment.entity;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Assignment — Bài tập gắn với một lịch hẹn hỗ trợ kỹ năng (quan hệ N-1 với Appointment).
 * Tách biệt hoàn toàn với Time Credit, Rating và không tự cấp chứng nhận.
 */
@Entity
@Table(name = "assignment", indexes = {
        @Index(name = "idx_assignment_appointment", columnList = "appointment_id"),
        @Index(name = "idx_assignment_mentor", columnList = "mentor_id"),
        @Index(name = "idx_assignment_learner", columnList = "learner_id"),
        @Index(name = "idx_assignment_status", columnList = "status")
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class Assignment extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "appointment_id", nullable = false)
    Appointment appointment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mentor_id", nullable = false)
    User mentor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "learner_id", nullable = false)
    User learner;

    /** Thứ tự hiển thị trong buổi học (1, 2, 3...) */
    @Column(name = "order_index", nullable = false)
    @Builder.Default
    Integer orderIndex = 1;

    @Column(name = "title", nullable = false, length = 255)
    String title;

    @Column(name = "description", columnDefinition = "TEXT", nullable = false)
    String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "assignment_type", length = 30, nullable = false)
    @Builder.Default
    AssignmentType assignmentType = AssignmentType.PRACTICE;

    /** Bài bắt buộc (tính vào điểm TB & tiến độ buổi học) hay luyện thêm */
    @Column(name = "is_required", nullable = false)
    @Builder.Default
    boolean required = true;

    @Enumerated(EnumType.STRING)
    @Column(name = "grading_mode", length = 30, nullable = false)
    @Builder.Default
    GradingMode gradingMode = GradingMode.TOTAL_SCORE;

    /** Thang điểm tối đa của bài (mặc định 10.00; hoặc tổng maxScore các mục nếu CRITERIA_SUM) */
    @Column(name = "max_score", nullable = false, precision = 6, scale = 2)
    @Builder.Default
    BigDecimal maxScore = new BigDecimal("10.00");

    /** Ngưỡng đạt trên thang 10 quy đổi (mặc định 5.00, mentor có thể chỉnh 1.00–10.00) */
    @Column(name = "passing_score", nullable = false, precision = 5, scale = 2)
    @Builder.Default
    BigDecimal passingScore = new BigDecimal("5.00");

    /** Số lượt nộp tối đa (null = không giới hạn, mặc định 3) */
    @Column(name = "max_attempts")
    @Builder.Default
    Integer maxAttempts = 3;

    /** Số lần học viên đã nộp */
    @Column(name = "attempt_count", nullable = false)
    @Builder.Default
    Integer attemptCount = 0;

    /** Hạn nộp bài (tùy chọn) */
    @Column(name = "due_at")
    Instant dueAt;

    /** Cho phép nộp sau hạn (gắn cờ Nộp trễ) hay khóa cứng */
    @Column(name = "allow_late_submission", nullable = false)
    @Builder.Default
    boolean allowLateSubmission = true;

    /** Danh sách file đính kèm của đề bài dạng JSON array (tối đa 5 file) */
    @Column(name = "prompt_attachments_json", columnDefinition = "TEXT")
    String promptAttachmentsJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 30, nullable = false)
    @Builder.Default
    AssignmentStatus status = AssignmentStatus.ASSIGNED;

    /** Điểm gốc lần chấm gần nhất (theo thang maxScore) */
    @Column(name = "latest_raw_score", precision = 6, scale = 2)
    BigDecimal latestRawScore;

    /** Điểm quy đổi thang 10 của lần chấm gần nhất */
    @Column(name = "latest_score", precision = 5, scale = 2)
    BigDecimal latestScore;

    /** Xếp loại của lần chấm gần nhất (Xuất sắc, Giỏi, Khá, Đạt, Cần làm lại, Chưa đạt) */
    @Column(name = "latest_grade_label", length = 40)
    String latestGradeLabel;

    @Column(name = "latest_submitted_at")
    Instant latestSubmittedAt;

    @Column(name = "latest_graded_at")
    Instant latestGradedAt;

    /** Mốc thời điểm đã gửi nhắc hạn trước 24 giờ (chống gửi trùng) */
    @Column(name = "reminder_24h_sent_at")
    Instant reminder24hSentAt;

    /** Mốc thời điểm đã gửi nhắc hạn trước 2 giờ (chống gửi trùng) */
    @Column(name = "reminder_2h_sent_at")
    Instant reminder2hSentAt;

    /** Mốc thời điểm đã gửi thông báo bài tập quá hạn (chống gửi trùng) */
    @Column(name = "overdue_notified_at")
    Instant overdueNotifiedAt;

    @Column(name = "is_deleted", nullable = false)
    @Builder.Default
    boolean deleted = false;

    @Version
    @Column(name = "version")
    @Builder.Default
    Long version = 0L;
}
