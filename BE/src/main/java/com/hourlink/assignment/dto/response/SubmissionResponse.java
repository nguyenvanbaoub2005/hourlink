package com.hourlink.assignment.dto.response;

import com.hourlink.assignment.dto.request.AttachmentDto;
import com.hourlink.assignment.enums.AssignmentStatus;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SubmissionResponse {
    UUID id;
    Integer attemptNo;
    String content;
    String submissionLink;
    List<AttachmentDto> attachments;
    Instant submittedAt;
    boolean late;
    BigDecimal rawScore;
    BigDecimal score;
    String gradeLabel;
    AssignmentStatus resultStatus;
    String strengths;
    String improvements;
    String mentorFeedback;
    Instant gradedAt;
    List<CriterionScoreResponse> criterionScores;
}
