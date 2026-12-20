package com.hourlink.admin.dto.response;

import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record AdminAssignmentResponse(
        UUID id,
        UUID appointmentId,
        String appointmentTitle,
        String appointmentStatus,
        String skillName,
        String categoryName,
        UUID mentorId,
        String mentorName,
        String mentorEmail,
        UUID learnerId,
        String learnerName,
        String learnerEmail,
        String title,
        AssignmentType assignmentType,
        boolean required,
        GradingMode gradingMode,
        BigDecimal maxScore,
        BigDecimal passingScore,
        Integer attemptCount,
        Integer maxAttempts,
        AssignmentStatus status,
        BigDecimal latestRawScore,
        BigDecimal latestScore,
        String latestGradeLabel,
        Instant dueAt,
        boolean overdue,
        Instant latestSubmittedAt,
        Instant latestGradedAt,
        Instant createdAt
) {}
