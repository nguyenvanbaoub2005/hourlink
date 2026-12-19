package com.hourlink.assignment.entity;

import com.hourlink.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;

/**
 * SubmissionCriterionScore — Điểm và nhận xét riêng của từng mục barem cho một lần nộp bài.
 */
@Entity
@Table(name = "submission_criterion_score", indexes = {
        @Index(name = "idx_sub_score_submission", columnList = "submission_id")
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SubmissionCriterionScore extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "submission_id", nullable = false)
    AssignmentSubmission submission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "criterion_id")
    AssignmentCriterion criterion;

    /** Snapshot tên mục lúc chấm để bảo toàn lịch sử */
    @Column(name = "criterion_name_snapshot", nullable = false, length = 120)
    String criterionNameSnapshot;

    /** Snapshot điểm tối đa của mục lúc chấm */
    @Column(name = "criterion_max_score_snapshot", nullable = false, precision = 6, scale = 2)
    BigDecimal criterionMaxScoreSnapshot;

    /** Điểm đạt được cho mục này (0.00 .. criterionMaxScoreSnapshot) */
    @Column(name = "score", nullable = false, precision = 6, scale = 2)
    BigDecimal score;

    @Column(name = "comment", length = 500)
    String comment;
}
