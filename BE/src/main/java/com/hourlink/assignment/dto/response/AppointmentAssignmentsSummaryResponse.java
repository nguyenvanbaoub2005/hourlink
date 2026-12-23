package com.hourlink.assignment.dto.response;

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
public class AppointmentAssignmentsSummaryResponse {
    UUID appointmentId;
    int totalCount;
    int requiredTotal;
    int requiredPassed;
    int gradedRequiredCount;
    int pendingGradeCount;
    BigDecimal averageScore;
    String averageGradeLabel;

    boolean viewerIsMentor;
    boolean canAssignNew;
    String cannotAssignReason;
    Instant assignWindowEndsAt;

    List<AssignmentResponse> assignments;
}
