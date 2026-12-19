package com.hourlink.assignment.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AssignmentDetailResponse {
    AssignmentResponse assignment;
    List<CriterionResponse> criteria;
    List<SubmissionResponse> submissions;

    boolean viewerIsMentor;
    boolean canEdit;
    boolean canDelete;
    boolean canSubmit;
    String cannotSubmitReason;
    boolean canGrade;
    boolean canRegrade;
    Instant regradeUntil;
    boolean canExtendDeadline;
    boolean canGrantAttempt;
}
