package com.hourlink.admin.dto.response;

import java.util.List;

public record AdminAuditStatsResponse(
        long totalLogs,
        long todayLogs,
        long last7DaysLogs,
        long uniqueAdminsCount,
        List<String> actionTypes,
        List<AdminActorOption> admins
) {
    public record AdminActorOption(String email, String name) {}
}
