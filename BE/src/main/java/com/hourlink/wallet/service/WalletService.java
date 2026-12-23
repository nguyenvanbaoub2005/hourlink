package com.hourlink.wallet.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.dto.response.WalletResponse;
import com.hourlink.wallet.dto.response.WalletTransactionResponse;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.entity.WalletTransaction;
import com.hourlink.wallet.enums.WalletTxType;
import com.hourlink.wallet.repository.WalletRepository;
import com.hourlink.wallet.repository.WalletTransactionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

/**
 * WalletService — Business logic cho module Wallet (chức năng 9.16 & 9.17).
 *
 * <p>Các phương thức internal (holdCredit, transferCredit, releaseCredit)
 * được gọi trong cùng @Transactional với AppointmentService để đảm bảo
 * tính toàn vẹn dữ liệu (nếu Appointment save lỗi thì Wallet cũng rollback).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class WalletService {

    private final WalletRepository walletRepository;
    private final WalletTransactionRepository txRepository;
    private final UserRepository userRepository;

    // ─── 1. Khởi tạo ví khi đăng ký (gọi từ AuthService) ────────────────────

    /**
     * Tạo Wallet mới với balance = 5.0 Time Credit khởi đầu.
     * Được gọi ngay sau khi User được lưu vào DB trong quá trình đăng ký.
     */
    @Transactional
    public Wallet initWallet(User user) {
        if (walletRepository.existsByUserId(user.getId())) {
            log.warn("initWallet called but wallet already exists for user [{}]", user.getId());
            return walletRepository.findByUserId(user.getId()).orElseThrow();
        }

        Wallet wallet = Wallet.builder()
                .user(user)
                .balance(5.0)
                .heldAmount(0.0)
                .totalEarned(5.0)
                .totalUsed(0.0)
                .build();
        wallet = walletRepository.save(wallet);

        // Ghi giao dịch BONUS khởi đầu
        recordTransaction(wallet, null, WalletTxType.BONUS, 5.0, wallet.getBalance(),
                "Time Credit khởi đầu khi tham gia HourLink");

        log.info("Wallet initialized for user [{}] with 5.0 Time Credit", user.getId());
        return wallet;
    }

    // ─── 2. Đọc thông tin ví (API endpoint) ──────────────────────────────────

    /** Lấy thông tin ví của người dùng đang đăng nhập. */
    public WalletResponse getMyWallet() {
        User currentUser = getCurrentUser();
        Wallet wallet = getWalletByUser(currentUser);
        return WalletResponse.fromEntity(wallet);
    }

    /** Lấy lịch sử giao dịch phân trang, mới nhất trước. */
    public Page<WalletTransactionResponse> getMyTransactions(int page, int size) {
        User currentUser = getCurrentUser();
        Wallet wallet = getWalletByUser(currentUser);
        return txRepository.findByWalletIdOrderByCreatedAtDesc(
                wallet.getId(), PageRequest.of(page, size))
                .map(WalletTransactionResponse::fromEntity);
    }

    // ─── 3. Wallet Hooks — gọi từ AppointmentService (cùng @Transactional) ──

    /**
     * HOOK: Appointment → CONFIRMED.
     * Tạm giữ {@code amount} Time Credit từ ví của Receiver.
     * Ném INSUFFICIENT_CREDIT nếu số dư không đủ.
     */
    @Transactional
    public void holdCredit(User receiver, Double amount, Appointment appointment) {
        Wallet wallet = getLockedWalletByUser(receiver);

        if (wallet.getBalance() < amount) {
            throw new AppException(ErrorCode.INSUFFICIENT_CREDIT);
        }

        wallet.setBalance(wallet.getBalance() - amount);
        wallet.setHeldAmount(wallet.getHeldAmount() + amount);
        walletRepository.save(wallet);

        recordTransaction(wallet, appointment, WalletTxType.HOLD, amount, wallet.getBalance(),
                "Tạm giữ cho lịch hẹn: " + appointment.getTitle());

        log.info("HOLD {} TC from receiver [{}] for appointment [{}]",
                amount, receiver.getId(), appointment.getId());
    }

    /**
     * HOOK: Appointment → COMPLETED (một trong hai người tham gia đã xác nhận).
     * Trừ Time Credit của Receiver (SPEND) và cộng cho Provider (EARN).
     */
    @Transactional
    public void transferCredit(Appointment appointment) {
        User receiver = appointment.getReceiver();
        User provider = appointment.getProvider();
        Double amount  = appointment.getTimeCreditAmount();

        // --- Receiver: release hold → SPEND ---
        Wallet receiverWallet = getLockedWalletByUser(receiver);
        if (receiverWallet.getHeldAmount() < amount) {
            // Fallback: trừ thẳng balance nếu chưa hold (trường hợp bất thường)
            log.warn("transferCredit: held_amount < amount for receiver [{}]. Deducting from balance.", receiver.getId());
            if (receiverWallet.getBalance() < amount) {
                throw new AppException(ErrorCode.INSUFFICIENT_CREDIT);
            }
            receiverWallet.setBalance(receiverWallet.getBalance() - amount);
        } else {
            receiverWallet.setHeldAmount(receiverWallet.getHeldAmount() - amount);
        }
        receiverWallet.setTotalUsed(receiverWallet.getTotalUsed() + amount);
        walletRepository.save(receiverWallet);

        recordTransaction(receiverWallet, appointment, WalletTxType.SPEND, amount,
                receiverWallet.getBalance(),
                "Thanh toán cho lịch hẹn: " + appointment.getTitle());

        // --- Provider: EARN ---
        Wallet providerWallet = getLockedWalletByUser(provider);
        providerWallet.setBalance(providerWallet.getBalance() + amount);
        providerWallet.setTotalEarned(providerWallet.getTotalEarned() + amount);
        walletRepository.save(providerWallet);

        recordTransaction(providerWallet, appointment, WalletTxType.EARN, amount,
                providerWallet.getBalance(),
                "Nhận Time Credit từ lịch hẹn: " + appointment.getTitle());

        log.info("TRANSFER {} TC: receiver [{}] → provider [{}] for appointment [{}]",
                amount, receiver.getId(), provider.getId(), appointment.getId());
    }

    /**
     * HOOK: Appointment → CANCELLED (sau khi đã CONFIRMED, tức đã hold).
     * Hoàn trả Time Credit tạm giữ về balance của Receiver.
     */
    @Transactional
    public void releaseCredit(Appointment appointment) {
        User receiver = appointment.getReceiver();
        Double amount  = appointment.getTimeCreditAmount();

        Wallet wallet = getLockedWalletByUser(receiver);

        // Chỉ release nếu thực sự đang hold
        if (wallet.getHeldAmount() <= 0) {
            log.warn("releaseCredit: no held amount to release for receiver [{}], appointment [{}]",
                    receiver.getId(), appointment.getId());
            return;
        }

        double releaseAmount = Math.min(amount, wallet.getHeldAmount());
        wallet.setHeldAmount(wallet.getHeldAmount() - releaseAmount);
        wallet.setBalance(wallet.getBalance() + releaseAmount);
        walletRepository.save(wallet);

        recordTransaction(wallet, appointment, WalletTxType.RELEASE, releaseAmount,
                wallet.getBalance(),
                "Hoàn trả Time Credit từ lịch hẹn đã hủy: " + appointment.getTitle());

        log.info("RELEASE {} TC to receiver [{}] for cancelled appointment [{}]",
                releaseAmount, receiver.getId(), appointment.getId());
    }

    /**
     * Giải phóng Time Credit escrow một cách nguyên tử khi Admin phân xử tranh chấp.
     * Bảo toàn bất biến sổ cái: (balance + heldAmount) == (totalEarned - totalUsed) cho cả hai ví.
     */
    @Transactional
    public void resolveDisputeEscrow(
            Appointment appointment,
            UUID disputeId,
            double refundAmount,
            double payoutAmount,
            String resolutionSummary) {
        if (appointment == null || disputeId == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Thông tin tranh chấp không hợp lệ.");
        }
        if (!Double.isFinite(refundAmount) || !Double.isFinite(payoutAmount)
                || refundAmount < 0.0 || payoutAmount < 0.0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Số lượng Time Credit hoàn trả/chi trả không hợp lệ.");
        }
        double rawTotal = appointment.getTimeCreditAmount() != null ? appointment.getTimeCreditAmount() : 0.0;
        if (!Double.isFinite(rawTotal) || rawTotal <= 0.0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Số Time Credit tạm giữ của buổi hẹn không hợp lệ.");
        }

        BigDecimal totalBd = BigDecimal.valueOf(rawTotal).setScale(2, RoundingMode.HALF_UP);
        BigDecimal refundBd = BigDecimal.valueOf(refundAmount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal payoutBd = BigDecimal.valueOf(payoutAmount).setScale(2, RoundingMode.HALF_UP);
        if (refundBd.add(payoutBd).subtract(totalBd).abs().compareTo(new BigDecimal("0.009")) > 0) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Tổng số Time Credit hoàn trả và chi trả phải bằng đúng số tiền đang tạm giữ của buổi hẹn.");
        }

        double total = totalBd.doubleValue();
        double refund = refundBd.doubleValue();
        double payout = payoutBd.doubleValue();

        String refundKey = "DISPUTE_REFUND:" + disputeId;
        String spendKey = "DISPUTE_SPEND:" + disputeId;
        String payoutKey = "DISPUTE_PAYOUT:" + disputeId;
        if (txRepository.existsByIdempotencyKey(refundKey)
                || txRepository.existsByIdempotencyKey(spendKey)
                || txRepository.existsByIdempotencyKey(payoutKey)) {
            throw new AppException(ErrorCode.DISPUTE_ALREADY_RESOLVED);
        }

        User receiver = appointment.getReceiver();
        User provider = appointment.getProvider();

        // Khóa ví theo thứ tự UUID cố định để tránh deadlock khi xử lý đồng thời.
        Wallet receiverWallet;
        Wallet providerWallet;
        if (receiver.getId().equals(provider.getId())) {
            receiverWallet = getLockedWalletByUser(receiver);
            providerWallet = receiverWallet;
        } else if (receiver.getId().compareTo(provider.getId()) <= 0) {
            receiverWallet = getLockedWalletByUser(receiver);
            providerWallet = getLockedWalletByUser(provider);
        } else {
            providerWallet = getLockedWalletByUser(provider);
            receiverWallet = getLockedWalletByUser(receiver);
        }

        double heldAvailable = round2(receiverWallet.getHeldAmount());
        double releasedHeld = Math.min(total, Math.max(0.0, heldAvailable));
        double deltaBalance = round2(releasedHeld - payout);
        if (receiverWallet.getBalance() + deltaBalance < -0.009) {
            throw new AppException(ErrorCode.INSUFFICIENT_CREDIT,
                    "Số dư của người nhận không đủ để giải phóng tranh chấp.");
        }

        receiverWallet.setHeldAmount(round2(Math.max(0.0, heldAvailable - releasedHeld)));
        receiverWallet.setBalance(round2(Math.max(0.0, receiverWallet.getBalance() + deltaBalance)));
        receiverWallet.setTotalUsed(round2(receiverWallet.getTotalUsed() + payout));
        walletRepository.save(receiverWallet);

        String noteSuffix = (resolutionSummary != null && !resolutionSummary.isBlank())
                ? " (" + resolutionSummary.trim() + ")"
                : "";
        if (refund > 0.0) {
            recordDisputeTransaction(
                    receiverWallet,
                    appointment,
                    disputeId,
                    WalletTxType.REFUND,
                    refund,
                    receiverWallet.getBalance(),
                    "Hoàn " + formatTc(refund) + " TC từ phân xử tranh chấp: " + appointment.getTitle() + noteSuffix,
                    refundKey);
        }
        if (payout > 0.0) {
            recordDisputeTransaction(
                    receiverWallet,
                    appointment,
                    disputeId,
                    WalletTxType.SPEND,
                    payout,
                    receiverWallet.getBalance(),
                    "Thanh toán " + formatTc(payout) + " TC theo kết quả phân xử tranh chấp: "
                            + appointment.getTitle() + noteSuffix,
                    spendKey);

            providerWallet.setBalance(round2(providerWallet.getBalance() + payout));
            providerWallet.setTotalEarned(round2(providerWallet.getTotalEarned() + payout));
            walletRepository.save(providerWallet);

            recordDisputeTransaction(
                    providerWallet,
                    appointment,
                    disputeId,
                    WalletTxType.EARN,
                    payout,
                    providerWallet.getBalance(),
                    "Nhận " + formatTc(payout) + " TC theo kết quả phân xử tranh chấp: "
                            + appointment.getTitle() + noteSuffix,
                    payoutKey);
        }

        log.info("DISPUTE ESCROW RESOLVED [{}] apt [{}]: refund={} TC, payout={} TC",
                disputeId, appointment.getId(), refund, payout);
    }

    // ─── 4. Internal helpers ──────────────────────────────────────────────────

    /** Tìm ví theo user; tự động tạo nếu chưa có (dành cho acc cũ). */
    public Wallet getWalletByUser(User user) {
        return walletRepository.findByUserId(user.getId())
                .orElseGet(() -> initWallet(user));
    }

    private Wallet getLockedWalletByUser(User user) {
        return walletRepository.findByUserIdForUpdate(user.getId())
                .orElseGet(() -> initWallet(user));
    }

    /** Ghi bản ghi WalletTransaction. Gọi bên trong @Transactional của caller. */
    private WalletTransaction recordTransaction(Wallet wallet,
                                                Appointment appointment,
                                                WalletTxType type,
                                                Double amount,
                                                Double balanceAfter,
                                                String description) {
        WalletTransaction tx = WalletTransaction.builder()
                .wallet(wallet)
                .appointment(appointment)
                .type(type)
                .amount(amount)
                .balanceAfter(balanceAfter)
                .description(description)
                .build();
        return txRepository.save(tx);
    }

    private WalletTransaction recordDisputeTransaction(Wallet wallet,
                                                       Appointment appointment,
                                                       UUID disputeId,
                                                       WalletTxType type,
                                                       Double amount,
                                                       Double balanceAfter,
                                                       String description,
                                                       String idempotencyKey) {
        WalletTransaction tx = WalletTransaction.builder()
                .wallet(wallet)
                .appointment(appointment)
                .type(type)
                .amount(amount)
                .balanceAfter(balanceAfter)
                .description(description)
                .referenceType("DISPUTE")
                .referenceId(disputeId)
                .idempotencyKey(idempotencyKey)
                .build();
        return txRepository.save(tx);
    }

    private static double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String formatTc(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }

    // ─── 5. Community Hook (US-38) ────────────────────────────────────────────

    /**
     * Cộng Time Credit BONUS vào ví của user sau khi tổ chức xác nhận tham gia hoạt động.
     * Được gọi từ CommunityService trong cùng @Transactional để đảm bảo toàn vẹn dữ liệu.
     *
     * @param user        Người nhận Time Credit
     * @param amount      Số TC cộng thêm
     * @param description Mô tả giao dịch
     */
    @Transactional
    public void addTimeCredit(User user, Double amount, String description) {
        Wallet wallet = getWalletByUser(user);
        wallet.setBalance(wallet.getBalance() + amount);
        wallet.setTotalEarned(wallet.getTotalEarned() + amount);
        walletRepository.save(wallet);

        recordTransaction(wallet, null, WalletTxType.BONUS, amount, wallet.getBalance(), description);

        log.info("COMMUNITY BONUS: +{} TC → user [{}] | reason: {}", amount, user.getId(), description);
    }

    /**
     * Cộng thưởng hoạt động cộng đồng đúng một lần cho mỗi participant.
     * Khóa ví và dùng idempotency key ở DB để chống hai request xác nhận đồng thời.
     *
     * @return true nếu giao dịch mới được tạo, false nếu đã thưởng trước đó
     */
    @Transactional
    public boolean addCommunityCredit(User user, Double amount, String description,
                                      UUID activityId, UUID participantId) {
        String idempotencyKey = "COMMUNITY_PARTICIPANT:" + participantId;
        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseGet(() -> initWallet(user));

        if (txRepository.existsByIdempotencyKey(idempotencyKey)) return false;

        wallet.setBalance(wallet.getBalance() + amount);
        wallet.setTotalEarned(wallet.getTotalEarned() + amount);
        walletRepository.save(wallet);

        WalletTransaction transaction = WalletTransaction.builder()
                .wallet(wallet)
                .type(WalletTxType.BONUS)
                .amount(amount)
                .balanceAfter(wallet.getBalance())
                .description(description)
                .referenceType("COMMUNITY_ACTIVITY")
                .referenceId(activityId)
                .idempotencyKey(idempotencyKey)
                .build();
        txRepository.save(transaction);
        return true;
    }

    /**
     * Cộng thưởng nhiệm vụ tuần đúng một lần cho mỗi (user, questCode, periodKey).
     * Khóa ví và dùng idempotency_key để chống cộng trùng và bảo toàn bất biến sổ cái:
     * (balance + heldAmount) == (totalEarned - totalUsed).
     */
    @Transactional
    public Wallet addQuestBonusCredit(
            User user,
            Double amount,
            String description,
            UUID claimId,
            String questCode,
            String periodKey) {
        if (user == null || amount == null || !Double.isFinite(amount) || amount <= 0.0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Thông tin thưởng nhiệm vụ tuần không hợp lệ.");
        }
        String idempotencyKey = "QUEST_BONUS:" + user.getId() + ":" + questCode + ":" + periodKey;
        Wallet wallet = walletRepository.findByUserIdForUpdate(user.getId())
                .orElseGet(() -> initWallet(user));

        if (txRepository.existsByIdempotencyKey(idempotencyKey)) {
            return wallet;
        }

        double bonus = round2(amount);
        wallet.setBalance(round2(wallet.getBalance() + bonus));
        wallet.setTotalEarned(round2(wallet.getTotalEarned() + bonus));
        wallet = walletRepository.save(wallet);

        WalletTransaction transaction = WalletTransaction.builder()
                .wallet(wallet)
                .type(WalletTxType.BONUS)
                .amount(bonus)
                .balanceAfter(wallet.getBalance())
                .description(description)
                .referenceType("WEEKLY_QUEST")
                .referenceId(claimId)
                .idempotencyKey(idempotencyKey)
                .build();
        txRepository.save(transaction);

        log.info("QUEST BONUS: +{} TC → user [{}] ({}:{})", bonus, user.getId(), questCode, periodKey);
        return wallet;
    }

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }
}
