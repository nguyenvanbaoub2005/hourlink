package com.hourlink.admin.service;

import com.hourlink.admin.dto.request.ResolveDisputeRequest;
import com.hourlink.admin.dto.response.AdminAppointmentDetailResponse;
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
import com.hourlink.skill.enums.SessionFormat;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.entity.WalletTransaction;
import com.hourlink.wallet.enums.WalletTxType;
import com.hourlink.wallet.repository.WalletRepository;
import com.hourlink.wallet.repository.WalletTransactionRepository;
import com.hourlink.wallet.service.WalletService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminAppointmentDisputeServiceTest {

    @Mock AppointmentRepository appointmentRepository;
    @Mock AppointmentCompletionRepository completionRepository;
    @Mock DisputeRepository disputeRepository;
    @Mock WalletRepository walletRepository;
    @Mock WalletTransactionRepository walletTransactionRepository;
    @Mock UserRepository userRepository;
    @Mock NotificationService notificationService;
    @Mock RatingService ratingService;
    @Mock AdminAuditService adminAuditService;

    WalletService walletService;
    AdminAppointmentService service;

    User admin;
    User provider;
    User receiver;
    Wallet providerWallet;
    Wallet receiverWallet;

    @BeforeEach
    void setUp() {
        walletService = new WalletService(walletRepository, walletTransactionRepository, userRepository);
        service = new AdminAppointmentService(
                appointmentRepository,
                completionRepository,
                disputeRepository,
                walletService,
                userRepository,
                notificationService,
                ratingService);
        service.setAdminAuditService(adminAuditService);

        admin = user("admin@hourlink.vn", "Quản trị viên");
        provider = user("mentor@hourlink.vn", "Mentor A");
        provider.setCompletedSessions(2);
        receiver = user("student@hourlink.vn", "Học viên B");
        receiver.setCompletedSessions(1);

        // Receiver started with 5 earned, held 2 TC for the disputed appointment => balance=3, held=2
        receiverWallet = Wallet.builder()
                .user(receiver)
                .balance(3.0)
                .heldAmount(2.0)
                .totalEarned(5.0)
                .totalUsed(0.0)
                .build();
        receiverWallet.setId(UUID.randomUUID());

        // Provider started with 5 earned, 0 held => balance=5
        providerWallet = Wallet.builder()
                .user(provider)
                .balance(5.0)
                .heldAmount(0.0)
                .totalEarned(5.0)
                .totalUsed(0.0)
                .build();
        providerWallet.setId(UUID.randomUUID());
    }

    @Test
    void resolveDispute_refundReceiver_refundsFullEscrowCancelsAndPreservesInvariant() {
        Appointment apt = disputedAppointment(2.0);
        Dispute dispute = openDispute(apt, receiver, "Mentor không vào phòng");

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.of(dispute));
        when(completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(apt.getId())).thenReturn(List.of());
        when(disputeRepository.saveAndFlush(any(Dispute.class))).thenAnswer(inv -> inv.getArgument(0));
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.existsByIdempotencyKey(any())).thenReturn(false);
        when(walletRepository.findByUserIdForUpdate(receiver.getId())).thenReturn(Optional.of(receiverWallet));
        when(walletRepository.findByUserIdForUpdate(provider.getId())).thenReturn(Optional.of(providerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.REFUND_RECEIVER)
                .resolutionNote("Đã xác minh mentor vắng mặt không báo trước.")
                .build();

        AdminAppointmentDetailResponse res = service.resolveDispute(apt.getId(), req, admin.getEmail());

        assertEquals(AppointmentStatus.CANCELLED, res.status());
        assertEquals(DisputeStatus.RESOLVED, res.dispute().status());
        assertEquals(2.0, res.dispute().refundAmount());
        assertEquals(0.0, res.dispute().providerPayoutAmount());

        assertEquals(5.0, receiverWallet.getBalance());
        assertEquals(0.0, receiverWallet.getHeldAmount());
        assertEquals(0.0, receiverWallet.getTotalUsed());
        assertInvariant(receiverWallet);

        assertEquals(5.0, providerWallet.getBalance());
        assertEquals(5.0, providerWallet.getTotalEarned());
        assertInvariant(providerWallet);

        assertEquals(2, provider.getCompletedSessions());
        assertEquals(1, receiver.getCompletedSessions());
        verify(ratingService, never()).checkAndAwardBadges(any());

        ArgumentCaptor<WalletTransaction> txCaptor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(walletTransactionRepository, times(1)).save(txCaptor.capture());
        assertEquals(WalletTxType.REFUND, txCaptor.getValue().getType());
        assertEquals(2.0, txCaptor.getValue().getAmount());
        assertEquals("DISPUTE_REFUND:" + dispute.getId(), txCaptor.getValue().getIdempotencyKey());

        verify(adminAuditService).record(
                eq(admin.getEmail()),
                eq("APPOINTMENT_DISPUTE_RESOLVE"),
                eq(AdminAuditTargetType.APPOINTMENT),
                eq(apt.getId()),
                eq(apt.getTitle()),
                any(),
                any());
        verify(notificationService).createNotification(
                eq(provider), eq(admin), eq(NotificationType.APPOINTMENT_DISPUTE_RESOLVED), any(), any(), eq(apt.getId()));
        verify(notificationService).createNotification(
                eq(receiver), eq(admin), eq(NotificationType.APPOINTMENT_DISPUTE_RESOLVED), any(), any(), eq(apt.getId()));
    }

    @Test
    void resolveDispute_payProvider_transfersFullEscrowCompletesAndPreservesInvariant() {
        Appointment apt = disputedAppointment(2.0);
        Dispute dispute = openDispute(apt, receiver, "Chưa hài lòng nhưng đã học đủ giờ");

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.of(dispute));
        when(completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(apt.getId())).thenReturn(List.of());
        when(disputeRepository.saveAndFlush(any(Dispute.class))).thenAnswer(inv -> inv.getArgument(0));
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.existsByIdempotencyKey(any())).thenReturn(false);
        when(walletRepository.findByUserIdForUpdate(receiver.getId())).thenReturn(Optional.of(receiverWallet));
        when(walletRepository.findByUserIdForUpdate(provider.getId())).thenReturn(Optional.of(providerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.PAY_PROVIDER)
                .resolutionNote("Mentor đã hoàn thành đầy đủ nội dung buổi học.")
                .build();

        AdminAppointmentDetailResponse res = service.resolveDispute(apt.getId(), req, admin.getEmail());

        assertEquals(AppointmentStatus.COMPLETED, res.status());
        assertEquals(0.0, res.dispute().refundAmount());
        assertEquals(2.0, res.dispute().providerPayoutAmount());

        assertEquals(3.0, receiverWallet.getBalance());
        assertEquals(0.0, receiverWallet.getHeldAmount());
        assertEquals(2.0, receiverWallet.getTotalUsed());
        assertInvariant(receiverWallet);

        assertEquals(7.0, providerWallet.getBalance());
        assertEquals(7.0, providerWallet.getTotalEarned());
        assertInvariant(providerWallet);

        assertEquals(3, provider.getCompletedSessions());
        assertEquals(2, receiver.getCompletedSessions());
        verify(ratingService).checkAndAwardBadges(provider);
        verify(ratingService).checkAndAwardBadges(receiver);

        ArgumentCaptor<WalletTransaction> txCaptor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(walletTransactionRepository, times(2)).save(txCaptor.capture());
        List<WalletTransaction> txs = txCaptor.getAllValues();
        assertTrue(txs.stream().anyMatch(t -> t.getType() == WalletTxType.SPEND
                && t.getIdempotencyKey().equals("DISPUTE_SPEND:" + dispute.getId())));
        assertTrue(txs.stream().anyMatch(t -> t.getType() == WalletTxType.EARN
                && t.getIdempotencyKey().equals("DISPUTE_PAYOUT:" + dispute.getId())));
    }

    @Test
    void resolveDispute_splitEscrow_splitsCreditConservesTotalAndPreservesBothInvariants() {
        Appointment apt = disputedAppointment(2.0);
        Dispute dispute = openDispute(apt, receiver, "Buổi học chỉ hoàn thành một phần nội dung");

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.of(dispute));
        when(completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(apt.getId())).thenReturn(List.of());
        when(disputeRepository.saveAndFlush(any(Dispute.class))).thenAnswer(inv -> inv.getArgument(0));
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.existsByIdempotencyKey(any())).thenReturn(false);
        when(walletRepository.findByUserIdForUpdate(receiver.getId())).thenReturn(Optional.of(receiverWallet));
        when(walletRepository.findByUserIdForUpdate(provider.getId())).thenReturn(Optional.of(providerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.SPLIT_ESCROW)
                .refundAmount(0.75)
                .providerPayoutAmount(1.25)
                .resolutionNote("Hoàn 0.75 TC do kết thúc sớm, trả 1.25 TC cho thời lượng thực học.")
                .build();

        AdminAppointmentDetailResponse res = service.resolveDispute(apt.getId(), req, admin.getEmail());

        assertEquals(AppointmentStatus.COMPLETED, res.status());
        assertEquals(0.75, res.dispute().refundAmount());
        assertEquals(1.25, res.dispute().providerPayoutAmount());

        assertEquals(3.75, receiverWallet.getBalance());
        assertEquals(0.0, receiverWallet.getHeldAmount());
        assertEquals(1.25, receiverWallet.getTotalUsed());
        assertInvariant(receiverWallet);

        assertEquals(6.25, providerWallet.getBalance());
        assertEquals(6.25, providerWallet.getTotalEarned());
        assertInvariant(providerWallet);

        verify(walletTransactionRepository, times(3)).save(any(WalletTransaction.class));
    }

    @Test
    void resolveDispute_splitEscrowInvalidSum_throwsInvalidRequest() {
        Appointment apt = disputedAppointment(2.0);
        Dispute dispute = openDispute(apt, receiver, "Lý do tranh chấp");

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.of(dispute));
        when(completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(apt.getId())).thenReturn(List.of());

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.SPLIT_ESCROW)
                .refundAmount(1.0)
                .providerPayoutAmount(0.5)
                .resolutionNote("Chia sai tổng số tiền escrow.")
                .build();

        AppException ex = assertThrows(AppException.class,
                () -> service.resolveDispute(apt.getId(), req, admin.getEmail()));
        assertEquals(ErrorCode.INVALID_REQUEST, ex.getErrorCode());
        verify(walletRepository, never()).save(any());
        verify(disputeRepository, never()).saveAndFlush(any());
    }

    @Test
    void resolveDispute_alreadyResolved_throwsDisputeAlreadyResolved() {
        Appointment apt = disputedAppointment(2.0);
        Dispute dispute = openDispute(apt, receiver, "Lý do cũ");
        dispute.setStatus(DisputeStatus.RESOLVED);

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.of(dispute));

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.REFUND_RECEIVER)
                .resolutionNote("Cố phân xử lại hồ sơ đã đóng.")
                .build();

        AppException ex = assertThrows(AppException.class,
                () -> service.resolveDispute(apt.getId(), req, admin.getEmail()));
        assertEquals(ErrorCode.DISPUTE_ALREADY_RESOLVED, ex.getErrorCode());
        verify(walletRepository, never()).save(any());
    }

    @Test
    void resolveDispute_nonDisputedAppointment_throwsInvalidStatus() {
        Appointment apt = disputedAppointment(2.0);
        apt.setStatus(AppointmentStatus.COMPLETED);

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.empty());

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.REFUND_RECEIVER)
                .resolutionNote("Lịch đã hoàn thành không thể phân xử.")
                .build();

        AppException ex = assertThrows(AppException.class,
                () -> service.resolveDispute(apt.getId(), req, admin.getEmail()));
        assertEquals(ErrorCode.APPOINTMENT_INVALID_STATUS, ex.getErrorCode());
    }

    @Test
    void resolveDispute_legacyDisputedWithoutDisputeRecord_createsAndResolves() {
        Appointment apt = disputedAppointment(2.0);
        AppointmentCompletion issueCompletion = AppointmentCompletion.builder()
                .appointment(apt)
                .user(receiver)
                .actualDurationMinutes(15)
                .hasIssue(true)
                .issueDescription("Mentor rớt mạng sau 15 phút")
                .confirmedAt(LocalDateTime.now())
                .build();
        issueCompletion.setId(UUID.randomUUID());

        when(userRepository.findByEmail(admin.getEmail())).thenReturn(Optional.of(admin));
        when(appointmentRepository.findByIdForUpdate(apt.getId())).thenReturn(Optional.of(apt));
        when(disputeRepository.findByAppointmentId(apt.getId())).thenReturn(Optional.empty());
        when(completionRepository.findByAppointmentIdOrderByConfirmedAtAsc(apt.getId()))
                .thenReturn(List.of(issueCompletion));
        when(disputeRepository.saveAndFlush(any(Dispute.class))).thenAnswer(inv -> {
            Dispute saved = inv.getArgument(0);
            if (saved.getId() == null) {
                saved.setId(UUID.randomUUID());
            }
            return saved;
        });
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.existsByIdempotencyKey(any())).thenReturn(false);
        when(walletRepository.findByUserIdForUpdate(receiver.getId())).thenReturn(Optional.of(receiverWallet));
        when(walletRepository.findByUserIdForUpdate(provider.getId())).thenReturn(Optional.of(providerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ResolveDisputeRequest req = ResolveDisputeRequest.builder()
                .resolutionType(DisputeResolutionType.REFUND_RECEIVER)
                .resolutionNote("Tạo hồ sơ từ xác nhận cũ và hoàn tiền.")
                .build();

        AdminAppointmentDetailResponse res = service.resolveDispute(apt.getId(), req, admin.getEmail());

        assertEquals(AppointmentStatus.CANCELLED, res.status());
        assertNotNull(res.dispute());
        assertEquals(DisputeStatus.RESOLVED, res.dispute().status());
        assertEquals("Mentor rớt mạng sau 15 phút", res.dispute().reason());
        assertEquals(receiver.getId(), res.dispute().openedById());
        assertInvariant(receiverWallet);
        assertInvariant(providerWallet);
    }

    private void assertInvariant(Wallet wallet) {
        double lhs = wallet.getBalance() + wallet.getHeldAmount();
        double rhs = wallet.getTotalEarned() - wallet.getTotalUsed();
        assertEquals(rhs, lhs, 0.0001, "Wallet ledger invariant broken for user " + wallet.getUser().getEmail());
    }

    private Appointment disputedAppointment(double tcAmount) {
        Appointment apt = Appointment.builder()
                .provider(provider)
                .receiver(receiver)
                .title("Luyện nói N3")
                .appointmentDate(LocalDate.now())
                .startTime(LocalTime.of(19, 0))
                .endTime(LocalTime.of(21, 0))
                .meetingType(SessionFormat.ONLINE)
                .locationOrLink("https://meet.jit.si/HourLink-test")
                .timeCreditAmount(tcAmount)
                .status(AppointmentStatus.DISPUTED)
                .build();
        apt.setId(UUID.randomUUID());
        return apt;
    }

    private Dispute openDispute(Appointment apt, User openedBy, String reason) {
        Dispute dispute = Dispute.builder()
                .appointment(apt)
                .openedBy(openedBy)
                .reason(reason)
                .status(DisputeStatus.OPEN)
                .build();
        dispute.setId(UUID.randomUUID());
        return dispute;
    }

    private User user(String email, String fullName) {
        User user = User.builder()
                .email(email)
                .fullName(fullName)
                .passwordHash("hash")
                .build();
        user.setId(UUID.randomUUID());
        return user;
    }
}
