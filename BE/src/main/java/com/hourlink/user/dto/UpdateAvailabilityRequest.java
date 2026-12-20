package com.hourlink.user.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.util.List;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UpdateAvailabilityRequest {

    @NotNull(message = "Danh sách khung giờ không được null")
    @Size(max = 50, message = "Tối đa 50 khung giờ rảnh mỗi tuần")
    @Valid
    List<AvailabilitySlotRequest> slots;
}
