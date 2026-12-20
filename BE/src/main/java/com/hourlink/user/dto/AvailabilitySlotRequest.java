package com.hourlink.user.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AvailabilitySlotRequest {

    @NotNull(message = "Thứ trong tuần không được để trống")
    @Min(value = 1, message = "Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ nhật)")
    @Max(value = 7, message = "Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ nhật)")
    Integer dayOfWeek;

    @NotNull(message = "Giờ bắt đầu không được để trống")
    LocalTime startTime;

    @NotNull(message = "Giờ kết thúc không được để trống")
    LocalTime endTime;
}
