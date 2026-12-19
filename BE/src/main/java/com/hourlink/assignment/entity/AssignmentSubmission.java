package com.hourlink.assignment.entity;

import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * AssignmentSubmission — Một lần nộp bài và kết quả chấm điểm tương ứng (lưu đầy đủ lịch sử các lần nộp).
 */
@Entity
@Table(name = "assignment_submission", indexes = {
        @Index(name = "idx_submission_assignment", columnList = "assignment_id")
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AssignmentSubmission extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignment_id", nullable = false)
    Assignment assignment;

    /** Lần nộp thứ mấy (1, 2, 3...) */
    @Column(name = "attempt_no", nullable = false)
    Integer attemptNo;

    @Column(name = "content", columnDefinition = "TEXT")
    String content;

    @Column(name = "submission_link", length = 500)
    String submissionLink;

    /** Danh sách file bài làm đính kèm dạng JSON array (tối đa 5 file) */
    @Column(name = "attachments_json", columnDefinition = "TEXT")
    String attachmentsJson;

    @Column(name = "submitted_at", nullable = false)
    Instant submittedAt;

    /** Có nộp sau hạn dueAt hay không */
    @Column(name = "is_late", nullable = false)
    @Builder.Default
    boolean late = false;

    /** Tổng điểm gốc đạt được (trên thang assignment.maxScore) */
    @Column(name = "raw_score", precision = 6, scale = 2)
    BigDecimal rawScore;

    /** Điểm quy đổi chuẩn về thang 10 (0.00 – 10.00, làm tròn HALF_UP 2 chữ số thập phân) */
    @Column(name = "score", precision = 5, scale = 2)
    BigDecimal score;

    @Column(name = "grade_label", length = 40)
    String gradeLabel;

    /** Kết quả chấm: PASSED, NEEDS_REVISION hoặc FAILED (null khi chưa chấm) */
    @Enumerated(EnumType.STRING)
    @Column(name = "result_status", length = 30)
    AssignmentStatus resultStatus;

    @Column(name = "strengths", columnDefinition = "TEXT")
    String strengths;

    @Column(name = "improvements", columnDefinition = "TEXT")
    String improvements;

    @Column(name = "mentor_feedback", columnDefinition = "TEXT")
    String mentorFeedback;

    @Column(name = "graded_at")
    Instant gradedAt;
}
