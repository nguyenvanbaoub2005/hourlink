package com.hourlink.user.dto;

import com.hourlink.user.entity.UserAvailabilitySlot;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalTime;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AvailabilitySlotResponse {

    UUID id;
    Integer dayOfWeek;
    LocalTime startTime;
    LocalTime endTime;

    public static AvailabilitySlotResponse fromEntity(UserAvailabilitySlot slot) {
        return AvailabilitySlotResponse.builder()
                .id(slot.getId())
                .dayOfWeek(slot.getDayOfWeek())
                .startTime(slot.getStartTime())
                .endTime(slot.getEndTime())
                .build();
    }
}
