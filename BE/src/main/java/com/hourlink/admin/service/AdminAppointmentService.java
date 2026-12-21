package com.hourlink.admin.service;

import com.hourlink.admin.dto.request.ResolveDisputeRequest;
import com.hourlink.admin.dto.response.AdminAppointmentConfirmationResponse;
import com.hourlink.admin.dto.response.AdminAppointmentDetailResponse;
import com.hourlink.admin.dto.response.AdminAppointmentDisputeResponse;
import com.hourlink.admin.dto.response.AdminAppointmentResponse;
import com.hourlink.admin.dto.response.AdminAppointmentStatsResponse;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.entity.AppointmentCompletion;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentCompletionRepository;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import com.hourlink.rating.service.RatingService;
import com.hourlink.report.entity.Dispute;
import com.hourlink.report.enums.DisputeResolutionType;
import com.hourlink.report.enums.DisputeStatus;
import com.hourlink.report.repository.DisputeRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.service.WalletService;
import jakarta.persistence.criteria.JoinType;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminAppointmentService {

    private static final double EPSILON = 0.009;
    private static final int MIN_NOTE_LENGTH = 5;
    private static final int MAX_NOTE_LENGTH = 1000;

    private final AppointmentRepository appointmentRepository;
    private final AppointmentCompletionRepository completionRepository;
    private final DisputeRepository disputeRepository;
    private final WalletService walletService;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final RatingService ratingService;

    private AdminAuditService adminAuditService;

    @Autowired(required = false)
    void setAdminAuditService(AdminAuditService adminAuditService) {
        this.adminAuditService = adminAuditService;
    }

    public Page<AdminAppointmentResponse> getAppointments(
            String search,
            AppointmentStatus status,
            UUID userId,
            LocalDate dateFrom,
            LocalDate dateTo,
            Pageable pageable) {
        if (dateFrom != null && dateTo != null && dateFrom.isAfter(dateTo)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Ngày bắt đầu không thể sau ngày kết thúc");
        }

        Specification<Appointment> spec = Specification.where(null);
        if (search != null && !search.isBlank()) {
            String keyword = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> {
                var provider = root.join("provider", JoinType.LEFT);
                var receiver = root.join("receiver", JoinType.LEFT);
                var skill = root.join("skill", JoinType.LEFT);
                query.distinct(true);
                return cb.or(
                        cb.like(cb.lower(root.get("title")), keyword),
                        cb.like(cb.lower(provider.get("fullName")), keyword),
                        cb.like(cb.lower(provider.get("email")), keyword),
                        cb.like(cb.lower(receiver.get("fullName")), keyword),
                        cb.like(cb.lower(receiver.get("email")), keyword),
                        cb.like(cb.lower(skill.get("name")), keyword));
            });
        }
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (userId != null) {
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.equal(root.get("provider").get("id"), userId),
                    cb.equal(root.get("receiver").get("id"), userId)));
        }
        if (dateFrom != null) {
            spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("appointmentDate"), dateFrom));
        }
        if (dateTo != null) {
            spec = spec.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("appointmentDate"), dateTo));
        }

        return appointmentRepository.findAll(spec, pageable).map(this::toSummary);
    }

    public AdminAppointmentDetailResponse getAppointment(UUID id) {
        Appointment appointment = getOrThrow(id);
        Dispute dispute = disputeRepository.findByAppointmentId(id).orElse(null);
        return toDetail(appointment, getConfirmationLog(id), dispute);
    }

    public List<AdminAppointmentConfirmationResponse> getConfirmationLog(UUID appointmentId) {
        getOrThrow(appointmentId);
        return completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(appointmentId)
                .stream().map(this::toConfirmation).toList();
    }

    public AdminAppointmentStatsResponse getStats() {
        long total = appointmentRepository.count();
        long pending = appointmentRepository.countByStatus(AppointmentStatus.PENDING);
        long active = appointmentRepository.countByStatus(AppointmentStatus.CONFIRMED)
                + appointmentRepository.countByStatus(AppointmentStatus.UPCOMING)
                + appointmentRepository.countByStatus(AppointmentStatus.IN_PROGRESS);
        long completed = appointmentRepository.countByStatus(AppointmentStatus.COMPLETED);
        long cancelled = appointmentRepository.countByStatus(AppointmentStatus.CANCELLED);
        long disputed = appointmentRepository.countByStatus(AppointmentStatus.DISPUTED);
        long rescheduled = appointmentRepository.countByStatus(AppointmentStatus.RESCHEDULED);
        return new AdminAppointmentStatsResponse(
                total, pending, active, completed, cancelled, disputed, rescheduled,
                percent(completed, total), percent(cancelled, total), percent(disputed, total));
    }

    @Transactional
    public AdminAppointmentDetailResponse resolveDispute(
            UUID appointmentId,
            ResolveDisputeRequest request,
            String adminEmail) {
        if (adminEmail == null || adminEmail.isBlank()) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        User admin = userRepository.findByEmail(adminEmail.trim())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));

        if (request == null || request.getResolutionType() == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Vui lòng chọn hình thức phân xử tranh chấp.");
        }
        String note = request.getResolutionNote() == null ? "" : request.getResolutionNote().trim();
        if (note.length() < MIN_NOTE_LENGTH || note.length() > MAX_NOTE_LENGTH) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Ghi chú phân xử phải từ " + MIN_NOTE_LENGTH + " đến " + MAX_NOTE_LENGTH + " ký tự.");
        }

        Appointment appointment = appointmentRepository.findByIdForUpdate(appointmentId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));

        Dispute existingDispute = disputeRepository.findByAppointmentId(appointmentId).orElse(null);
        if (existingDispute != null && existingDispute.getStatus() == DisputeStatus.RESOLVED) {
            throw new AppException(ErrorCode.DISPUTE_ALREADY_RESOLVED);
        }
        if (appointment.getStatus() != AppointmentStatus.DISPUTED) {
            throw new AppException(ErrorCode.APPOINTMENT_INVALID_STATUS,
                    "Chỉ có thể phân xử lịch hẹn đang ở trạng thái tranh chấp (DISPUTED).");
        }

        List<AppointmentCompletion> completions =
                completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(appointmentId);
        Dispute dispute = existingDispute != null
                ? existingDispute
                : buildLegacyDispute(appointment, completions);

        double total = round2(appointment.getTimeCreditAmount() != null ? appointment.getTimeCreditAmount() : 0.0);
        if (!Double.isFinite(total) || total <= 0.0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Số Time Credit tạm giữ của buổi hẹn không hợp lệ.");
        }

        DisputeResolutionType resolutionType = request.getResolutionType();
        double refund;
        double payout;
        switch (resolutionType) {
            case REFUND_RECEIVER -> {
                refund = total;
                payout = 0.0;
            }
            case PAY_PROVIDER -> {
                refund = 0.0;
                payout = total;
            }
            case SPLIT_ESCROW -> {
                if (request.getRefundAmount() == null || request.getProviderPayoutAmount() == null) {
                    throw new AppException(ErrorCode.INVALID_REQUEST,
                            "Vui lòng nhập đầy đủ số Time Credit hoàn cho học viên và chi trả cho mentor.");
                }
                if (!Double.isFinite(request.getRefundAmount()) || !Double.isFinite(request.getProviderPayoutAmount())
                        || request.getRefundAmount() < 0.0 || request.getProviderPayoutAmount() < 0.0) {
                    throw new AppException(ErrorCode.INVALID_REQUEST,
                            "Số Time Credit hoàn trả và chi trả phải lớn hơn hoặc bằng 0.");
                }
                refund = round2(request.getRefundAmount());
                payout = round2(request.getProviderPayoutAmount());
                if (Math.abs(round2(refund + payout) - total) > EPSILON) {
                    throw new AppException(ErrorCode.INVALID_REQUEST,
                            "Tổng số Time Credit hoàn cho học viên và chi trả cho mentor phải bằng "
                                    + formatTc(total) + " TC.");
                }
            }
            default -> throw new AppException(ErrorCode.INVALID_REQUEST, "Hình thức phân xử không hợp lệ.");
        }

        dispute.setStatus(DisputeStatus.RESOLVED);
        dispute.setResolutionType(resolutionType);
        dispute.setRefundAmount(refund);
        dispute.setProviderPayoutAmount(payout);
        dispute.setResolvedBy(admin);
        dispute.setResolutionNote(note);
        dispute.setResolvedAt(Instant.now());
        dispute = disputeRepository.saveAndFlush(dispute);

        UUID disputeId = dispute.getId() != null ? dispute.getId() : appointment.getId();
        walletService.resolveDisputeEscrow(appointment, disputeId, refund, payout, note);

        User provider = appointment.getProvider();
        User receiver = appointment.getReceiver();
        if (resolutionType == DisputeResolutionType.REFUND_RECEIVER) {
            appointment.setStatus(AppointmentStatus.CANCELLED);
            appointment.setCancelReason(truncate("Phân xử tranh chấp (Hoàn 100% TC cho người nhận): " + note, 500));
        } else {
            appointment.setStatus(AppointmentStatus.COMPLETED);
            provider.setCompletedSessions(provider.getCompletedSessions() + 1);
            receiver.setCompletedSessions(receiver.getCompletedSessions() + 1);
            userRepository.save(provider);
            userRepository.save(receiver);
            ratingService.checkAndAwardBadges(provider);
            ratingService.checkAndAwardBadges(receiver);
        }
        appointmentRepository.save(appointment);

        if (adminAuditService != null) {
            String summary = "Phân xử tranh chấp (" + resolutionLabel(resolutionType) + ") · Hoàn "
                    + formatTc(refund) + " TC / Trả " + formatTc(payout) + " TC";
            String details = "Ghi chú: " + note
                    + " | Mentor: " + provider.getEmail()
                    + " | Học viên: " + receiver.getEmail();
            adminAuditService.record(
                    adminEmail,
                    "APPOINTMENT_DISPUTE_RESOLVE",
                    AdminAuditTargetType.APPOINTMENT,
                    appointment.getId(),
                    appointment.getTitle(),
                    summary,
                    details);
        }

        String providerBody = payout > 0.0
                ? "Buổi hẹn \"" + appointment.getTitle() + "\" đã được phân xử. Bạn nhận +"
                        + formatTc(payout) + " TC. Ghi chú: " + note
                : "Buổi hẹn \"" + appointment.getTitle() + "\" đã được phân xử (hoàn 100% TC cho học viên, 0 TC chi trả). Ghi chú: "
                        + note;
        String receiverBody = refund > 0.0
                ? "Buổi hẹn \"" + appointment.getTitle() + "\" đã được phân xử. Bạn được hoàn +"
                        + formatTc(refund) + " TC. Ghi chú: " + note
                : "Buổi hẹn \"" + appointment.getTitle() + "\" đã được phân xử (0 TC hoàn trả, chi trả 100% cho mentor). Ghi chú: "
                        + note;

        notificationService.createNotification(
                provider,
                admin,
                NotificationType.APPOINTMENT_DISPUTE_RESOLVED,
                "Đã phân xử tranh chấp buổi hẹn",
                providerBody,
                appointment.getId());
        notificationService.createNotification(
                receiver,
                admin,
                NotificationType.APPOINTMENT_DISPUTE_RESOLVED,
                "Đã phân xử tranh chấp buổi hẹn",
                receiverBody,
                appointment.getId());

        List<AdminAppointmentConfirmationResponse> confirmationResponses =
                completions.stream().map(this::toConfirmation).toList();
        return toDetail(appointment, confirmationResponses, dispute);
    }

    private Dispute buildLegacyDispute(Appointment appointment, List<AppointmentCompletion> completions) {
        AppointmentCompletion issueCompletion = null;
        for (int i = completions.size() - 1; i >= 0; i--) {
            if (Boolean.TRUE.equals(completions.get(i).getHasIssue())) {
                issueCompletion = completions.get(i);
                break;
            }
        }
        User openedBy = issueCompletion != null && issueCompletion.getUser() != null
                ? issueCompletion.getUser()
                : appointment.getReceiver();
        String reason = issueCompletion != null
                && issueCompletion.getIssueDescription() != null
                && !issueCompletion.getIssueDescription().isBlank()
                ? issueCompletion.getIssueDescription().trim()
                : "Tranh chấp phát sinh khi xác nhận hoàn thành buổi hẹn";
        return Dispute.builder()
                .appointment(appointment)
                .openedBy(openedBy)
                .reason(reason)
                .status(DisputeStatus.OPEN)
                .build();
    }

    private Appointment getOrThrow(UUID id) {
        return appointmentRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    private AdminAppointmentResponse toSummary(Appointment a) {
        return new AdminAppointmentResponse(
                a.getId(), a.getTitle(), a.getStatus(), a.getAppointmentDate(), a.getStartTime(), a.getEndTime(),
                a.getMeetingType(), a.getTimeCreditAmount(),
                a.getProvider().getId(), a.getProvider().getFullName(), a.getProvider().getEmail(),
                a.getReceiver().getId(), a.getReceiver().getFullName(), a.getReceiver().getEmail(),
                a.getSkill() == null ? null : a.getSkill().getId(),
                a.getSkill() == null ? null : a.getSkill().getName(), a.getCreatedAt());
    }

    private AdminAppointmentConfirmationResponse toConfirmation(AppointmentCompletion c) {
        return new AdminAppointmentConfirmationResponse(
                c.getId(), c.getUser().getId(), c.getUser().getFullName(), c.getUser().getEmail(),
                c.getActualDurationMinutes(), c.getContentCompleted(), c.getHasIssue(),
                c.getIssueDescription(), c.getConfirmedAt());
    }

    private AdminAppointmentDisputeResponse toDispute(Dispute d) {
        if (d == null) {
            return null;
        }
        return new AdminAppointmentDisputeResponse(
                d.getId(),
                d.getStatus(),
                d.getOpenedBy() != null ? d.getOpenedBy().getId() : null,
                d.getOpenedBy() != null ? d.getOpenedBy().getFullName() : null,
                d.getOpenedBy() != null ? d.getOpenedBy().getEmail() : null,
                d.getReason(),
                d.getResolutionType(),
                d.getRefundAmount(),
                d.getProviderPayoutAmount(),
                d.getResolvedBy() != null ? d.getResolvedBy().getId() : null,
                d.getResolvedBy() != null ? d.getResolvedBy().getFullName() : null,
                d.getResolvedBy() != null ? d.getResolvedBy().getEmail() : null,
                d.getResolutionNote(),
                d.getResolvedAt(),
                d.getCreatedAt());
    }

    private AdminAppointmentDetailResponse toDetail(
            Appointment a,
            List<AdminAppointmentConfirmationResponse> confirmations,
            Dispute dispute) {
        return new AdminAppointmentDetailResponse(
                a.getId(), a.getTitle(), a.getDescription(), a.getStatus(), a.getAppointmentDate(),
                a.getStartTime(), a.getEndTime(), a.getMeetingType(), a.getLocationOrLink(),
                a.getTimeCreditAmount(), a.getNotes(), a.getCancelReason(), a.getRescheduleProposedTime(),
                a.getExtraCreditStatus(), a.getProvider().getId(), a.getProvider().getFullName(),
                a.getProvider().getEmail(), a.getReceiver().getId(), a.getReceiver().getFullName(),
                a.getReceiver().getEmail(), a.getProposedBy() == null ? null : a.getProposedBy().getId(),
                a.getSkill() == null ? null : a.getSkill().getId(),
                a.getSkill() == null ? null : a.getSkill().getName(),
                a.getInvitation() == null ? null : a.getInvitation().getId(),
                a.getCreatedAt(), a.getUpdatedAt(), confirmations, toDispute(dispute));
    }

    private String resolutionLabel(DisputeResolutionType type) {
        return switch (type) {
            case REFUND_RECEIVER -> "Hoàn 100% học viên";
            case PAY_PROVIDER -> "Trả 100% mentor";
            case SPLIT_ESCROW -> "Chia Escrow";
        };
    }

    private static double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String formatTc(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }

    private static String truncate(String value, int maxLen) {
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    private double percent(long value, long total) {
        return total == 0 ? 0 : Math.round(value * 10_000.0 / total) / 100.0;
    }
}
