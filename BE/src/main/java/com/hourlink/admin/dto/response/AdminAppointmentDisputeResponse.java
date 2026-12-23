package com.hourlink.admin.dto.response;

import com.hourlink.report.enums.DisputeResolutionType;
import com.hourlink.report.enums.DisputeStatus;

import java.time.Instant;
import java.util.UUID;

public record AdminAppointmentDisputeResponse(
        UUID id,
        DisputeStatus status,
        UUID openedById,
        String openedByName,
        String openedByEmail,
        String reason,
        DisputeResolutionType resolutionType,
        Double refundAmount,
        Double providerPayoutAmount,
        UUID resolvedById,
        String resolvedByName,
        String resolvedByEmail,
        String resolutionNote,
        Instant resolvedAt,
        Instant createdAt
) {
}
