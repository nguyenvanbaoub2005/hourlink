package com.hourlink.admin.dto.request;

import com.hourlink.report.enums.DisputeResolutionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class ResolveDisputeRequest {

    @NotNull(message = "Hình thức phân xử không được để trống")
    DisputeResolutionType resolutionType;

    Double refundAmount;

    Double providerPayoutAmount;

    @NotBlank(message = "Ghi chú phân xử không được để trống")
    @Size(min = 5, max = 1000, message = "Ghi chú phân xử phải từ 5 đến 1000 ký tự")
    String resolutionNote;
}
