package com.hourlink.appointment.dto.response;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.enums.ExtraCreditStatus;
import com.hourlink.report.entity.Dispute;
import com.hourlink.skill.enums.SessionFormat;
import lombok.*;
import lombok.experimental.FieldDefaults;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Getter @Setter @Builder @AllArgsConstructor @NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AppointmentResponse {

    UUID id;

    UUID providerId;
    String providerName;
    String providerAvatarUrl;

    UUID receiverId;
    String receiverName;
    String receiverAvatarUrl;

    UUID proposedById;
    String proposedByName;

    UUID invitationId;
    UUID skillId;
    String skillName;

    String title;
    String description;
    LocalDate appointmentDate;
    LocalTime startTime;
    LocalTime endTime;
    SessionFormat meetingType;
    String locationOrLink;
    Double timeCreditAmount;
    String notes;

    AppointmentStatus status;
    String cancelReason;
    String rescheduleProposedTime;
    ExtraCreditStatus extraCreditStatus;

    UUID previousAppointmentId;
    String previousAppointmentTitle;
    Integer sessionNumber;
    UUID followUpAppointmentId;
    AppointmentStatus followUpAppointmentStatus;
    AppointmentDisputeResponse dispute;

    Instant createdAt;
    Instant updatedAt;

    public static AppointmentResponse fromEntity(Appointment a) {
        return AppointmentResponse.builder()
                .id(a.getId())
                .providerId(a.getProvider().getId())
                .providerName(a.getProvider().getFullName())
                .providerAvatarUrl(a.getProvider().getAvatarUrl())
                .receiverId(a.getReceiver().getId())
                .receiverName(a.getReceiver().getFullName())
                .receiverAvatarUrl(a.getReceiver().getAvatarUrl())
                .proposedById(a.getProposedBy() != null ? a.getProposedBy().getId() : null)
                .proposedByName(a.getProposedBy() != null ? a.getProposedBy().getFullName() : null)
                .invitationId(a.getInvitation() != null ? a.getInvitation().getId() : null)
                .skillId(a.getSkill() != null ? a.getSkill().getId() : null)
                .skillName(a.getSkill() != null ? a.getSkill().getName() : null)
                .title(a.getTitle())
                .description(a.getDescription())
                .appointmentDate(a.getAppointmentDate())
                .startTime(a.getStartTime())
                .endTime(a.getEndTime())
                .meetingType(a.getMeetingType())
                .locationOrLink(a.getLocationOrLink())
                .timeCreditAmount(a.getTimeCreditAmount())
                .notes(a.getNotes())
                .status(a.getStatus())
                .cancelReason(a.getCancelReason())
                .rescheduleProposedTime(a.getRescheduleProposedTime())
                .extraCreditStatus(a.getExtraCreditStatus())
                .previousAppointmentId(a.getPreviousAppointment() != null ? a.getPreviousAppointment().getId() : null)
                .previousAppointmentTitle(a.getPreviousAppointment() != null ? a.getPreviousAppointment().getTitle() : null)
                .sessionNumber(a.getSessionNumber())
                .createdAt(a.getCreatedAt())
                .updatedAt(a.getUpdatedAt())
                .build();
    }

    public static AppointmentResponse fromEntity(Appointment a, Appointment followUp) {
        AppointmentResponse response = fromEntity(a);
        if (followUp != null) {
            response.setFollowUpAppointmentId(followUp.getId());
            response.setFollowUpAppointmentStatus(followUp.getStatus());
        }
        return response;
    }

    public static AppointmentResponse fromEntity(Appointment a, Appointment followUp, Dispute dispute) {
        AppointmentResponse response = fromEntity(a, followUp);
        if (dispute != null) {
            response.setDispute(AppointmentDisputeResponse.fromEntity(dispute));
        }
        return response;
    }
}
