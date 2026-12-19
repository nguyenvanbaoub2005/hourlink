package com.hourlink.assignment.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AttachmentDto {

    @NotBlank(message = "Đường dẫn tệp không được để trống")
    @Size(max = 1000, message = "Đường dẫn tệp quá dài")
    String url;

    @Size(max = 300)
    String publicId;

    @NotBlank(message = "Tên tệp không được để trống")
    @Size(max = 255)
    String name;

    /** IMAGE, VIDEO, AUDIO hoặc DOCUMENT */
    @Size(max = 30)
    String fileType;

    Long fileSize;
}
