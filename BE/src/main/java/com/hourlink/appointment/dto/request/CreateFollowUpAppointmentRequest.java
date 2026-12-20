package com.hourlink.appointment.dto.request;

import com.hourlink.skill.enums.SessionFormat;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;
import java.time.LocalTime;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CreateFollowUpAppointmentRequest {

    @Size(max = 255, message = "Tiêu đề tối đa 255 ký tự")
    String title;

    String description;

    @NotNull(message = "Ngày hẹn không được để trống")
    LocalDate appointmentDate;

    @NotNull(message = "Giờ bắt đầu không được để trống")
    LocalTime startTime;

    @NotNull(message = "Giờ kết thúc không được để trống")
    LocalTime endTime;

    SessionFormat meetingType;

    /** Địa điểm (bắt buộc nếu OFFLINE) hoặc link họp Online (để trống sẽ tự sinh phòng HourLink Meet mới) */
    String locationOrLink;

    @DecimalMin(value = "0.5", message = "Time Credit tối thiểu là 0.5 TC")
    @DecimalMax(value = "24.0", message = "Time Credit tối đa là 24 TC")
    Double timeCreditAmount;

    String notes;
}
