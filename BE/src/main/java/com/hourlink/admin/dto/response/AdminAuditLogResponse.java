package com.hourlink.admin.dto.response;

import com.hourlink.admin.enums.AdminAuditTargetType;

import java.time.Instant;
import java.util.UUID;

public record AdminAuditLogResponse(
        UUID id,
        UUID adminId,
        String adminEmail,
        String adminName,
        String actionType,
        AdminAuditTargetType targetType,
        UUID targetId,
        String targetLabel,
        String summary,
        String details,
        Instant createdAt
) {}
