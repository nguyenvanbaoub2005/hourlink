package com.hourlink.admin.dto.response;

import com.hourlink.assignment.dto.request.AttachmentDto;
import com.hourlink.assignment.enums.AssignmentStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminAssignmentDetailResponse(
        AdminAssignmentResponse summary,
        String description,
        boolean allowLateSubmission,
        List<AttachmentDto> promptAttachments,
        List<CriterionItem> criteria,
        List<SubmissionItem> submissions
) {
    public record CriterionItem(
            UUID id,
            Integer orderIndex,
            String name,
            String description,
            BigDecimal maxScore
    ) {}

    public record CriterionScoreItem(
            UUID id,
            String criterionName,
            BigDecimal criterionMaxScore,
            BigDecimal score,
            String comment
    ) {}

    public record SubmissionItem(
            UUID id,
            Integer attemptNo,
            String content,
            String submissionLink,
            List<AttachmentDto> attachments,
            Instant submittedAt,
            boolean late,
            BigDecimal rawScore,
            BigDecimal score,
            String gradeLabel,
            AssignmentStatus resultStatus,
            String strengths,
            String improvements,
            String mentorFeedback,
            Instant gradedAt,
            List<CriterionScoreItem> criterionScores
    ) {}
}
