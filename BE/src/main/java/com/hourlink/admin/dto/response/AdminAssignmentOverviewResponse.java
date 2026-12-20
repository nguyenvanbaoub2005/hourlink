package com.hourlink.admin.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminAssignmentOverviewResponse(
        long totalAssignments,
        long requiredAssignments,
        long gradedCount,
        long passedCount,
        long needsRevisionCount,
        long failedCount,
        long waitingGradeCount,
        long notSubmittedCount,
        long overdueCount,
        long pendingGradeOver7DaysCount,
        Double averageScore,
        Double passRatePercent,
        Double failOrRevisionRatePercent,
        Double overdueRatePercent,
        Double onTimeRatePercent,
        Double avgGradingHours,
        List<GradeDistributionItem> gradeDistribution,
        List<PendingAlertItem> pendingOver7Days,
        Instant generatedAt
) {
    public record GradeDistributionItem(
            String key,
            String label,
            long count,
            double percent,
            String color
    ) {}

    public record PendingAlertItem(
            UUID id,
            String title,
            String skillName,
            String mentorName,
            String mentorEmail,
            String learnerName,
            Instant submittedAt,
            long waitingDays
    ) {}
}
