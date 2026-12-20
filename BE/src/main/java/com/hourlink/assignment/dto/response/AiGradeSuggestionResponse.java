package com.hourlink.assignment.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Gợi ý điểm số & nhận xét nháp từ AI Co-pilot cho một bài nộp cụ thể.
 * Chỉ dùng để hỗ trợ mentor tham khảo — KHÔNG tự động lưu hay chốt điểm.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AiGradeSuggestionResponse {

    BigDecimal suggestedRawScore;
    BigDecimal suggestedNormalizedScore;
    List<SuggestedCriterionScore> criterionSuggestions;
    String strengths;
    String improvements;
    String mentorFeedback;
    String summaryNote;

    /** Nguồn phân tích minh bạch: GEMINI hoặc RULE_BASED */
    String source;
    String model;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class SuggestedCriterionScore {
        UUID criterionId;
        String criterionName;
        BigDecimal criterionMaxScore;
        BigDecimal suggestedScore;
        String comment;
    }
}
