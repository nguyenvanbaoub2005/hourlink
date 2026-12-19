package com.hourlink.assignment.dto.request;

import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CreateAssignmentRequest {

    @NotBlank(message = "Tiêu đề bài tập không được để trống")
    @Size(max = 255, message = "Tiêu đề tối đa 255 ký tự")
    String title;

    @NotBlank(message = "Nội dung / yêu cầu bài tập không được để trống")
    @Size(max = 5000, message = "Nội dung bài tập tối đa 5000 ký tự")
    String description;

    @Builder.Default
    AssignmentType assignmentType = AssignmentType.PRACTICE;

    @Builder.Default
    Boolean required = true;

    @Builder.Default
    GradingMode gradingMode = GradingMode.TOTAL_SCORE;

    /** Dùng khi TOTAL_SCORE (mặc định 10.00; VD có thể nhập 20, 40, 100 nếu bài có thang sẵn) */
    @DecimalMin(value = "1.00", message = "Thang điểm tối đa tối thiểu là 1")
    @DecimalMax(value = "1000.00", message = "Thang điểm tối đa không vượt quá 1000")
    BigDecimal maxScore;

    /** Ngưỡng đạt trên thang 10 quy đổi (mặc định 5.00) */
    @DecimalMin(value = "1.00", message = "Điểm đạt tối thiểu là 1.0")
    @DecimalMax(value = "10.00", message = "Điểm đạt tối đa là 10.0")
    BigDecimal passingScore;

    /** Số lượt nộp tối đa (null = không giới hạn, 1–10; mặc định 3) */
    @Min(value = 1, message = "Số lượt nộp tối thiểu là 1")
    @Max(value = 10, message = "Số lượt nộp tối đa là 10")
    Integer maxAttempts;

    /** Khi true thì đặt maxAttempts = null (không giới hạn lượt nộp) */
    @Builder.Default
    Boolean unlimitedAttempts = false;

    /** Hạn nộp bài (tùy chọn, nếu đặt phải ở tương lai) */
    Instant dueAt;

    /** Mặc định cho phép nộp trễ (gắn nhãn Nộp trễ) */
    @Builder.Default
    Boolean allowLateSubmission = true;

    /** Tối đa 10 file đính kèm đề bài */
    @Valid
    @Size(max = 10, message = "Tối đa 10 tệp đính kèm cho đề bài")
    List<AttachmentDto> promptAttachments;

    /** Danh sách 2–6 mục điểm khi gradingMode = CRITERIA_SUM */
    @Valid
    List<CriterionRequest> criteria;
}
