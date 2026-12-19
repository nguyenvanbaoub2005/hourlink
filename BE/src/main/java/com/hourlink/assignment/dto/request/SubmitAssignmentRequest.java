package com.hourlink.assignment.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SubmitAssignmentRequest {

    @Size(max = 5000, message = "Nội dung bài nộp tối đa 5000 ký tự")
    String content;

    @Size(max = 500, message = "Đường link tối đa 500 ký tự")
    String submissionLink;

    @Valid
    @Size(max = 10, message = "Tối đa 10 tệp đính kèm cho mỗi lần nộp")
    List<AttachmentDto> attachments;
}
