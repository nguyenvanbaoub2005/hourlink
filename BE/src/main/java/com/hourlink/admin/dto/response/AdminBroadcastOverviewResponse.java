package com.hourlink.admin.dto.response;

public record AdminBroadcastOverviewResponse(
        long totalBroadcasts,
        long broadcastsToday,
        long totalDelivered,
        long allUsersCount,
        long individualCount,
        long organizationCount
) {}
