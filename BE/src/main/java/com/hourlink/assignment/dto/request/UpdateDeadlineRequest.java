package com.hourlink.assignment.dto.request;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UpdateDeadlineRequest {

    /** Hạn nộp mới (null để gỡ hạn nộp; nếu có phải ở tương lai) */
    Instant dueAt;

    Boolean allowLateSubmission;
}
