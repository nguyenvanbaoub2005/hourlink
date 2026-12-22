package com.hourlink.gamification.dto.response;

public record ClaimQuestResponse(
        String questCode,
        String periodKey,
        double rewardTc,
        boolean newlyClaimed,
        double newWalletBalance,
        GamificationSummaryResponse summary
) {
}
