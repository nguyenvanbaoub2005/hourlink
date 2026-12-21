package com.hourlink.admin.dto.response;

import com.hourlink.admin.enums.BroadcastAudience;

import java.time.Instant;
import java.util.UUID;

public record AdminBroadcastResponse(
        UUID id,
        String title,
        String body,
        BroadcastAudience audience,
        boolean sendPush,
        int recipientCount,
        int pushQueuedCount,
        String adminEmail,
        String adminName,
        Instant createdAt
) {}
