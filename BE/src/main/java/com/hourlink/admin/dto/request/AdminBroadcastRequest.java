package com.hourlink.admin.dto.request;

import com.hourlink.admin.enums.BroadcastAudience;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminBroadcastRequest {

    @NotBlank(message = "Tiêu đề thông báo không được để trống")
    @Size(max = 200, message = "Tiêu đề thông báo tối đa 200 ký tự")
    private String title;

    @NotBlank(message = "Nội dung thông báo không được để trống")
    @Size(max = 2000, message = "Nội dung thông báo tối đa 2000 ký tự")
    private String body;

    @NotNull(message = "Vui lòng chọn nhóm người nhận")
    private BroadcastAudience audience;

    @Builder.Default
    private boolean sendPush = true;
}
