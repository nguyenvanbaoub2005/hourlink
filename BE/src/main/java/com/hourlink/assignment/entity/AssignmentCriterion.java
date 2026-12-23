package com.hourlink.assignment.entity;

import com.hourlink.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;

/**
 * AssignmentCriterion — Một mục điểm trong barem (khi GradingMode = CRITERIA_SUM).
 */
@Entity
@Table(name = "assignment_criterion", indexes = {
        @Index(name = "idx_criterion_assignment", columnList = "assignment_id")
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AssignmentCriterion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignment_id", nullable = false)
    Assignment assignment;

    @Column(name = "order_index", nullable = false)
    @Builder.Default
    Integer orderIndex = 1;

    @Column(name = "name", nullable = false, length = 120)
    String name;

    @Column(name = "description", length = 400)
    String description;

    /** Điểm tối đa của mục này (VD: 4.00, 2.50, 10.00...) */
    @Column(name = "max_score", nullable = false, precision = 6, scale = 2)
    BigDecimal maxScore;
}
