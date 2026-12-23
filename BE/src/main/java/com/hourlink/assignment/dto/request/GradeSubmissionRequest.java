package com.hourlink.assignment.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class GradeSubmissionRequest {

    /** Dùng khi bài ở chế độ TOTAL_SCORE (0.00 .. assignment.maxScore, tối đa 2 chữ số thập phân) */
    @DecimalMin(value = "0.00", message = "Điểm không được âm")
    BigDecimal rawScore;

    /** Dùng khi bài ở chế độ CRITERIA_SUM (phải chấm đủ toàn bộ mục của bài) */
    @Valid
    List<CriterionScoreRequest> criterionScores;

    @Size(max = 2000, message = "Mục điểm làm tốt tối đa 2000 ký tự")
    String strengths;

    @Size(max = 2000, message = "Mục cần cải thiện tối đa 2000 ký tự")
    String improvements;

    @Size(max = 3000, message = "Nhận xét chung tối đa 3000 ký tự")
    String mentorFeedback;
}
