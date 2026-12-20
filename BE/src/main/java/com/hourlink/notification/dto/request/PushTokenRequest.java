package com.hourlink.notification.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class PushTokenRequest {

    @NotBlank(message = "Push token không được để trống")
    @Size(max = 255, message = "Push token quá dài")
    String token;

    @NotBlank(message = "Nền tảng không được để trống")
    @Size(max = 20, message = "Tên nền tảng không hợp lệ")
    String platform;

    @Size(max = 120, message = "Tên thiết bị quá dài")
    String deviceName;
}
