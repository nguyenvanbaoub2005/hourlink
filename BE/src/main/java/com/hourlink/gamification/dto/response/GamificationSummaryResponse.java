package com.hourlink.gamification.dto.response;

import java.time.LocalDate;
import java.util.List;

public record GamificationSummaryResponse(
        String periodKey,
        LocalDate weekStartDate,
        LocalDate weekEndDate,
        int currentStreakWeeks,
        int longestStreakWeeks,
        boolean activeThisWeek,
        int activeWeeksCount,
        int completedQuestsCount,
        double earnedQuestTcThisWeek,
        double maxQuestTcThisWeek,
        List<WeeklyQuestItem> quests
) {
    public record WeeklyQuestItem(
            String code,
            String title,
            String description,
            int progress,
            int target,
            double rewardTc,
            boolean completed,
            boolean claimed,
            String actionRoute
    ) {
    }
}
