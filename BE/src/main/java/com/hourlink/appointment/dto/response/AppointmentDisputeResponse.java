package com.hourlink.appointment.dto.response;

import com.hourlink.report.entity.Dispute;
import com.hourlink.report.enums.DisputeResolutionType;
import com.hourlink.report.enums.DisputeStatus;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AppointmentDisputeResponse {

    UUID id;
    DisputeStatus status;
    String reason;
    UUID openedById;
    String openedByName;
    DisputeResolutionType resolutionType;
    Double refundAmount;
    Double providerPayoutAmount;
    String resolvedByName;
    String resolutionNote;
    Instant resolvedAt;
    Instant createdAt;

    public static AppointmentDisputeResponse fromEntity(Dispute d) {
        if (d == null) {
            return null;
        }
        return AppointmentDisputeResponse.builder()
                .id(d.getId())
                .status(d.getStatus())
                .reason(d.getReason())
                .openedById(d.getOpenedBy() != null ? d.getOpenedBy().getId() : null)
                .openedByName(d.getOpenedBy() != null ? d.getOpenedBy().getFullName() : null)
                .resolutionType(d.getResolutionType())
                .refundAmount(d.getRefundAmount())
                .providerPayoutAmount(d.getProviderPayoutAmount())
                .resolvedByName(d.getResolvedBy() != null ? d.getResolvedBy().getFullName() : null)
                .resolutionNote(d.getResolutionNote())
                .resolvedAt(d.getResolvedAt())
                .createdAt(d.getCreatedAt())
                .build();
    }
}
