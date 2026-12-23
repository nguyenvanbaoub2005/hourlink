package com.hourlink.assignment.dto.response;

import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.List;

/**
 * Kết quả gợi ý đề bài tập & barem chấm điểm từ AI Co-pilot.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AiGeneratedAssignmentResponse {

    String title;
    String description;
    AssignmentType assignmentType;
    GradingMode gradingMode;
    BigDecimal maxScore;
    BigDecimal passingScore;
    List<SuggestedCriterion> criteria;

    /** Nguồn sinh gợi ý minh bạch: GEMINI hoặc RULE_BASED */
    String source;
    String model;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class SuggestedCriterion {
        String name;
        String description;
        BigDecimal maxScore;
    }
}
