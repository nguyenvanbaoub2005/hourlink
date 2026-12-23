package com.hourlink.assignment.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CriterionRequest {

    @NotBlank(message = "Tên mục tiêu chí không được để trống")
    @Size(max = 120, message = "Tên mục tiêu chí tối đa 120 ký tự")
    String name;

    @Size(max = 400, message = "Mô tả tiêu chí tối đa 400 ký tự")
    String description;

    @NotNull(message = "Điểm tối đa của mục không được để trống")
    @DecimalMin(value = "0.50", message = "Điểm tối đa của mỗi mục tối thiểu là 0.5")
    @DecimalMax(value = "1000.00", message = "Điểm tối đa của mỗi mục không vượt quá 1000")
    BigDecimal maxScore;
}
