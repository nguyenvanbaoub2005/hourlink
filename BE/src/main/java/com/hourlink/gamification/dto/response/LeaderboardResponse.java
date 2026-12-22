package com.hourlink.gamification.dto.response;

import com.hourlink.gamification.enums.LeaderboardPeriod;
import com.hourlink.gamification.enums.LeaderboardType;

import java.util.List;
import java.util.UUID;

/**
 * Bảng vinh danh công khai — tuyệt đối KHÔNG chứa email, số điện thoại hay dữ liệu nhạy cảm.
 */
public record LeaderboardResponse(
        LeaderboardType type,
        LeaderboardPeriod period,
        String periodLabel,
        List<LeaderboardEntry> entries,
        LeaderboardEntry currentUserEntry
) {
    public record LeaderboardEntry(
            int rank,
            UUID userId,
            String fullName,
            String avatarUrl,
            String region,
            double reputationScore,
            long primaryCount,
            double secondaryMetric,
            String metricLabel,
            String secondaryLabel,
            boolean currentUser
    ) {
    }
}
