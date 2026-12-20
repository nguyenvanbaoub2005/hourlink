package com.hourlink.user.dto;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class DayAvailabilityResponse {

    UUID userId;
    LocalDate date;
    Integer dayOfWeek;
    boolean hasConfiguredSchedule;
    List<TimeRangeDto> configuredSlots;
    List<TimeRangeDto> bookedSlots;
    List<TimeRangeDto> availableSlots;
}
