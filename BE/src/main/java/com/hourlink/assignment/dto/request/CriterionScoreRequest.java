package com.hourlink.assignment.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CriterionScoreRequest {

    @NotNull(message = "Thiếu mã mục tiêu chí")
    UUID criterionId;

    @NotNull(message = "Vui lòng nhập điểm cho mục tiêu chí")
    @DecimalMin(value = "0.00", message = "Điểm không được âm")
    BigDecimal score;

    @Size(max = 500, message = "Nhận xét cho từng mục tối đa 500 ký tự")
    String comment;
}
