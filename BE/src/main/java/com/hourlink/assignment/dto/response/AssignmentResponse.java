package com.hourlink.assignment.dto.response;

import com.hourlink.assignment.dto.request.AttachmentDto;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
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
public class AssignmentResponse {
    UUID id;
    UUID appointmentId;
    String appointmentTitle;
    String skillName;
    String categoryName;
    String appointmentStatus;

    UUID mentorId;
    String mentorName;
    String mentorAvatarUrl;

    UUID learnerId;
    String learnerName;
    String learnerAvatarUrl;

    Integer orderIndex;
    String title;
    String description;
    AssignmentType assignmentType;
    boolean required;
    GradingMode gradingMode;
    BigDecimal maxScore;
    BigDecimal passingScore;
    Integer maxAttempts;
    Integer attemptCount;
    Instant dueAt;
    boolean allowLateSubmission;
    boolean overdue;
    List<AttachmentDto> promptAttachments;

    AssignmentStatus status;
    BigDecimal latestRawScore;
    BigDecimal latestScore;
    String latestGradeLabel;
    Instant latestSubmittedAt;
    Instant latestGradedAt;
    Instant createdAt;
}
