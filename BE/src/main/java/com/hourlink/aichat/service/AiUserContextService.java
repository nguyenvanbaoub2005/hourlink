package com.hourlink.aichat.service;

import com.hourlink.aichat.dto.AiActionCard;
import com.hourlink.aichat.dto.AiUserContextSnapshot;
import com.hourlink.aichat.dto.AiUserContextSnapshot.AssignmentItem;
import com.hourlink.aichat.dto.AiUserContextSnapshot.SkillMatchItem;
import com.hourlink.aichat.dto.AiUserContextSnapshot.UpcomingAppointmentItem;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.repository.SkillRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Thu thập ngữ cảnh chỉ-đọc từ dữ liệu thật của chính người dùng đang đăng nhập
 * và sinh các Action Cards (tối đa 3 thẻ) cho Trợ lý AI HourLink.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AiUserContextService {

    static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATE_TIME_FMT =
            DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy").withZone(BUSINESS_ZONE);

    private static final List<AppointmentStatus> ACTIVE_APPOINTMENT_STATUSES = List.of(
            AppointmentStatus.PENDING,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.UPCOMING,
            AppointmentStatus.IN_PROGRESS,
            AppointmentStatus.RESCHEDULED,
            AppointmentStatus.DISPUTED
    );

    private static final Set<String> STOP_WORDS = Set.of(
            "la", "gi", "toi", "minh", "ban", "cua", "co", "khong", "duoc", "cho", "voi",
            "va", "hay", "hoac", "nay", "kia", "nao", "nhu", "the", "de", "can", "muon",
            "lam", "xem", "nhe", "nha", "oi", "em", "chi", "mot", "cac", "nhung", "trong",
            "tu", "den", "sau", "truoc", "bao", "nhieu", "hon", "it", "ve", "tai", "khi",
            "da", "dang", "se", "roi", "chua", "giup", "goi", "tim", "mentor", "nguoi",
            "ho", "tro", "phu", "hop", "ky", "nang", "day", "hoc", "bi", "tuan", "hom",
            "thang", "tinh", "hinh", "tong", "quan", "so", "du", "vi", "tc", "time",
            "credit", "gio", "tin", "dung", "bai", "tap", "han", "nop", "cham", "diem",
            "tien", "do", "ket", "qua", "lich", "hen", "buoi", "ranh", "sap", "danh",
            "gia", "gan", "con", "nhat", "nen", "lai", "ra", "sao", "het",
            "neu", "thi", "ma", "boi", "cung", "rat", "may", "chac", "phai", "biet",
            "hieu", "noi", "hoi", "xin", "chao", "cam", "on", "vang", "oke", "ok",
            "vay", "nhi", "ta", "chung"
    );

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final AppointmentRepository appointmentRepository;
    private final AssignmentRepository assignmentRepository;
    private final SkillRepository skillRepository;
    private final UserAvailabilitySlotRepository availabilitySlotRepository;

    public AiUserContextSnapshot buildSnapshot(String userEmail, String latestQuestion) {
        if (userEmail == null || userEmail.isBlank()) {
            return null;
        }
        User user = userRepository.findByEmail(userEmail.trim()).orElse(null);
        if (user == null || user.isDeleted() || user.isLocked()) {
            return null;
        }

        UUID userId = user.getId();
        Instant now = Instant.now();
        LocalDate today = LocalDate.now(BUSINESS_ZONE);

        Wallet wallet = walletRepository.findByUserId(userId).orElse(null);
        double balance = wallet != null && wallet.getBalance() != null ? round2(wallet.getBalance()) : 0.0;
        double heldAmount = wallet != null && wallet.getHeldAmount() != null ? round2(wallet.getHeldAmount()) : 0.0;
        double totalEarned = wallet != null && wallet.getTotalEarned() != null ? round2(wallet.getTotalEarned()) : 0.0;
        double totalUsed = wallet != null && wallet.getTotalUsed() != null ? round2(wallet.getTotalUsed()) : 0.0;

        int slotCount = availabilitySlotRepository
                .findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(userId)
                .size();

        List<UpcomingAppointmentItem> upcomingAppointments = appointmentRepository
                .findUpcomingWithDetailsForUser(userId, ACTIVE_APPOINTMENT_STATUSES, PageRequest.of(0, 8))
                .stream()
                .filter(a -> a.getStatus() == AppointmentStatus.IN_PROGRESS
                        || a.getStatus() == AppointmentStatus.DISPUTED
                        || (a.getAppointmentDate() != null && !a.getAppointmentDate().isBefore(today)))
                .limit(3)
                .map(a -> toUpcomingItem(a, userId))
                .toList();

        List<Assignment> learnerAssignments = assignmentRepository.findAllWithDetailsByLearnerId(userId);
        List<AssignmentItem> learnerTodo = learnerAssignments.stream()
                .filter(a -> a.getStatus() == AssignmentStatus.ASSIGNED
                        || a.getStatus() == AssignmentStatus.NEEDS_REVISION)
                .map(a -> toLearnerAssignmentItem(a, now))
                .sorted(Comparator
                        .comparing(AssignmentItem::overdue).reversed()
                        .thenComparing(AssignmentItem::dueAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .limit(5)
                .toList();

        int gradedCount = 0;
        int passedCount = 0;
        BigDecimal scoreSum = BigDecimal.ZERO;
        for (Assignment a : learnerAssignments) {
            if (a.getLatestScore() != null) {
                gradedCount++;
                scoreSum = scoreSum.add(a.getLatestScore());
            }
            if (a.getStatus() == AssignmentStatus.PASSED) {
                passedCount++;
            }
        }
        Double avgScore = gradedCount > 0
                ? scoreSum.divide(BigDecimal.valueOf(gradedCount), 2, RoundingMode.HALF_UP).doubleValue()
                : null;

        List<AssignmentItem> mentorToGrade = assignmentRepository.findAllWithDetailsByMentorId(userId)
                .stream()
                .filter(a -> a.getStatus() == AssignmentStatus.SUBMITTED)
                .sorted(Comparator.comparing(Assignment::getLatestSubmittedAt,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .limit(5)
                .map(a -> toMentorAssignmentItem(a, now))
                .toList();

        List<SkillMatchItem> matchingSkills = findMatchingSkills(userId, latestQuestion);

        return new AiUserContextSnapshot(
                userId,
                safeText(user.getFullName(), "Bạn"),
                safeText(user.getRegion(), null),
                round2(user.getReputationScore()),
                user.getCompletedSessions(),
                balance,
                heldAmount,
                totalEarned,
                totalUsed,
                slotCount,
                upcomingAppointments,
                learnerTodo,
                mentorToGrade,
                gradedCount,
                passedCount,
                avgScore,
                matchingSkills
        );
    }

    public String formatPromptContext(AiUserContextSnapshot snapshot) {
        if (snapshot == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        sb.append("[DỮ LIỆU THẬT CỦA NGƯỜI DÙNG HIỆN TẠI]\n");
        sb.append("Chỉ trích dẫn số liệu có trong khối này; tuyệt đối không bịa lịch hẹn, bài tập, số dư hay tiết lộ email/SĐT của ai.\n");
        sb.append("- Hồ sơ: ").append(snapshot.fullName());
        if (snapshot.region() != null) {
            sb.append(" | Khu vực: ").append(snapshot.region());
        }
        sb.append(" | Điểm uy tín: ").append(formatTc(snapshot.reputationScore()))
                .append(" | Số buổi đã hoàn thành: ").append(snapshot.completedSessions()).append('\n');

        sb.append("- Ví Time Credit: Khả dụng ").append(formatTc(snapshot.walletBalance()))
                .append(" TC | Đang tạm giữ ").append(formatTc(snapshot.walletHeldAmount()))
                .append(" TC | Tổng đã kiếm ").append(formatTc(snapshot.walletTotalEarned()))
                .append(" TC | Tổng đã dùng ").append(formatTc(snapshot.walletTotalUsed())).append(" TC\n");

        sb.append("- Lịch rảnh theo tuần đang bật: ").append(snapshot.weeklyAvailabilitySlotCount()).append(" khung giờ\n");

        sb.append("- Lịch hẹn sắp tới/đang hoạt động (").append(snapshot.upcomingAppointments().size()).append("):\n");
        if (snapshot.upcomingAppointments().isEmpty()) {
            sb.append("  (Hiện chưa có lịch hẹn sắp tới)\n");
        } else {
            for (UpcomingAppointmentItem apt : snapshot.upcomingAppointments()) {
                sb.append("  * ").append(apt.title())
                        .append(" | Vai trò: ").append("MENTOR".equals(apt.role()) ? "Người hỗ trợ" : "Học viên")
                        .append(" | Với: ").append(apt.partnerName())
                        .append(" | ").append(apt.appointmentDate() != null ? DATE_FMT.format(apt.appointmentDate()) : "?")
                        .append(' ').append(apt.startTime() != null ? TIME_FMT.format(apt.startTime()) : "?")
                        .append('-').append(apt.endTime() != null ? TIME_FMT.format(apt.endTime()) : "?")
                        .append(" | Trạng thái: ").append(apt.status())
                        .append(" | ").append(formatTc(apt.timeCreditAmount())).append(" TC\n");
            }
        }

        sb.append("- Bài tập cần làm của học viên (").append(snapshot.learnerTodoAssignments().size()).append("):\n");
        if (snapshot.learnerTodoAssignments().isEmpty()) {
            sb.append("  (Không có bài tập tồn đọng)\n");
        } else {
            for (AssignmentItem item : snapshot.learnerTodoAssignments()) {
                sb.append("  * ").append(item.title())
                        .append(" | Trạng thái: ").append(item.status())
                        .append(" | Hạn: ").append(formatInstant(item.dueAt()))
                        .append(item.overdue() ? " [QUÁ HẠN]" : "")
                        .append(" | Mentor: ").append(item.counterpartyName());
                if (item.latestScore() != null) {
                    sb.append(" | Điểm gần nhất: ").append(formatTc(item.latestScore())).append("/10");
                }
                sb.append('\n');
            }
        }

        sb.append("- Bài tập chờ chấm (vai trò Mentor, ").append(snapshot.mentorToGradeAssignments().size()).append("):\n");
        if (snapshot.mentorToGradeAssignments().isEmpty()) {
            sb.append("  (Không có bài chờ chấm)\n");
        } else {
            for (AssignmentItem item : snapshot.mentorToGradeAssignments()) {
                sb.append("  * ").append(item.title())
                        .append(" | Học viên: ").append(item.counterpartyName())
                        .append(" | Hạn: ").append(formatInstant(item.dueAt())).append('\n');
            }
        }

        sb.append("- Tiến độ bài tập học viên: Đã chấm ").append(snapshot.gradedLearnerAssignmentsCount())
                .append(" bài | Đạt ").append(snapshot.passedLearnerAssignmentsCount()).append(" bài");
        if (snapshot.learnerAvgScore() != null) {
            sb.append(" | Điểm trung bình: ").append(formatTc(snapshot.learnerAvgScore())).append("/10");
        }
        sb.append('\n');

        if (!snapshot.matchingSkills().isEmpty()) {
            sb.append("- Mentor & kỹ năng công khai phù hợp câu hỏi:\n");
            for (SkillMatchItem skill : snapshot.matchingSkills()) {
                sb.append("  * ").append(skill.skillName())
                        .append(" | Mentor: ").append(skill.mentorName())
                        .append(" | Uy tín: ").append(formatTc(skill.mentorReputation()))
                        .append(" (").append(skill.mentorCompletedSessions()).append(" buổi)");
                if (skill.categoryName() != null) {
                    sb.append(" | Danh mục: ").append(skill.categoryName());
                }
                if (skill.format() != null) {
                    sb.append(" | Hình thức: ").append(skill.format());
                }
                if (skill.mentorRegion() != null) {
                    sb.append(" | Khu vực: ").append(skill.mentorRegion());
                }
                sb.append('\n');
            }
        }
        sb.append("Lưu ý: Nếu có Action Cards phù hợp ở bên dưới câu trả lời, hãy gợi ý người dùng bấm vào thẻ đó để thao tác ngay.");
        return sb.toString();
    }

    public List<AiActionCard> buildActionCards(AiUserContextSnapshot snapshot, String latestQuestion) {
        if (snapshot == null || latestQuestion == null || latestQuestion.isBlank()) {
            return List.of();
        }
        String q = normalize(latestQuestion);

        boolean asksOverview = hasAnyPhrase(q, "tuan nay", "hom nay", "tong quan", "tinh hinh", "cua toi", "can lam gi");
        boolean asksSchedule = hasAnyPhrase(q, "lich hen", "buoi hoc", "sap toi", "lich ranh", "gap mat", "hen");
        boolean asksAssignment = hasAnyPhrase(q, "bai tap", "han nop", "nop bai", "cham bai", "lam bai", "diem", "tien do", "ket qua");
        boolean asksAnalytics = hasAnyPhrase(q, "tien do", "thong ke", "diem", "danh gia", "ket qua");
        boolean asksWallet = hasAnyWordOrPhrase(q, "vi", "tc", "time credit", "so du", "gio tin dung", "tam giu", "escrow");
        boolean asksMentor = hasAnyPhrase(q, "mentor", "goi y", "tim", "nguoi ho tro", "day", "ky nang", "hoc");
        boolean asksPost = hasAnyPhrase(q, "dang yeu cau", "tao yeu cau", "dang bai", "dang ky nang");

        boolean hasKeywordMentor = snapshot.matchingSkills().stream().anyMatch(SkillMatchItem::keywordMatched);
        Map<String, AiActionCard> cards = new LinkedHashMap<>();

        if (asksAssignment || asksOverview) {
            if (!snapshot.learnerTodoAssignments().isEmpty()) {
                AssignmentItem first = snapshot.learnerTodoAssignments().get(0);
                String subtitle = first.overdue()
                        ? "Đã quá hạn · Cần nộp sớm"
                        : (first.dueAt() != null ? "Hạn: " + formatInstant(first.dueAt()) : "Mentor: " + first.counterpartyName());
                addCard(cards, new AiActionCard(
                        "ASSIGNMENT",
                        "Làm bài: " + truncate(first.title(), 38),
                        subtitle,
                        "/assignment/" + first.id()
                ));
            }
        }

        if (asksAnalytics) {
            String subtitle = snapshot.learnerAvgScore() != null
                    ? "Điểm TB: " + formatTc(snapshot.learnerAvgScore()) + "/10 · Đạt "
                            + snapshot.passedLearnerAssignmentsCount() + "/" + snapshot.gradedLearnerAssignmentsCount()
                    : "Xem biểu đồ tiến độ học tập";
            addCard(cards, new AiActionCard(
                    "ANALYTICS",
                    "Xem Thống kê Học tập",
                    subtitle,
                    "/profile/learning-analytics"
            ));
        }

        if (asksAssignment || asksOverview) {
            if (!snapshot.mentorToGradeAssignments().isEmpty()) {
                AssignmentItem firstGrade = snapshot.mentorToGradeAssignments().get(0);
                addCard(cards, new AiActionCard(
                        "ASSIGNMENT",
                        "Chấm bài: " + truncate(firstGrade.title(), 36),
                        "Học viên: " + firstGrade.counterpartyName(),
                        "/assignment/" + firstGrade.id()
                ));
            }
        }

        if (asksSchedule || asksOverview) {
            int maxAppointments = asksSchedule ? 2 : 1;
            int added = 0;
            for (UpcomingAppointmentItem apt : snapshot.upcomingAppointments()) {
                if (added >= maxAppointments) break;
                String subtitle = (apt.appointmentDate() != null ? DATE_FMT.format(apt.appointmentDate()) : "")
                        + (apt.startTime() != null ? " · " + TIME_FMT.format(apt.startTime()) : "")
                        + " · " + apt.partnerName();
                addCard(cards, new AiActionCard(
                        "APPOINTMENT",
                        truncate(apt.title(), 42),
                        subtitle.trim(),
                        "/appointment/" + apt.id()
                ));
                added++;
            }
            if (asksSchedule && snapshot.weeklyAvailabilitySlotCount() == 0) {
                addCard(cards, new AiActionCard(
                        "AVAILABILITY",
                        "Cập nhật lịch rảnh tuần",
                        "Giúp AI ghép đúng khung giờ hơn",
                        "/profile/availability"
                ));
            }
        }

        if (asksWallet) {
            addCard(cards, new AiActionCard(
                    "WALLET",
                    "Mở Ví Time Credit",
                    "Khả dụng: " + formatTc(snapshot.walletBalance()) + " TC · Tạm giữ: "
                            + formatTc(snapshot.walletHeldAmount()) + " TC",
                    "/profile/wallet"
            ));
        }

        if (asksMentor || hasKeywordMentor) {
            int added = 0;
            for (SkillMatchItem skill : snapshot.matchingSkills()) {
                if (added >= 2) break;
                Map<String, String> params = new LinkedHashMap<>();
                params.put("receiverId", skill.mentorId().toString());
                params.put("receiverName", skill.mentorName());
                params.put("skillId", skill.skillId().toString());
                params.put("skillName", skill.skillName());
                addCard(cards, new AiActionCard(
                        "MENTOR",
                        "Mời " + skill.mentorName(),
                        skill.skillName() + " · Uy tín " + formatTc(skill.mentorReputation()),
                        "/profile/send-invitation",
                        params
                ));
                added++;
            }
            if (added == 0) {
                addCard(cards, new AiActionCard(
                        "EXPLORE",
                        "Khám phá mentor phù hợp",
                        "Tìm theo kỹ năng, hình thức và lịch rảnh",
                        "/(tabs)/explore"
                ));
            }
        }

        if (asksPost) {
            addCard(cards, new AiActionCard(
                    "POST",
                    "Đăng yêu cầu hỗ trợ",
                    "AI sẽ gợi ý danh mục và mentor phù hợp",
                    "/(tabs)/post"
            ));
        }

        if (asksAssignment && snapshot.learnerTodoAssignments().isEmpty() && snapshot.mentorToGradeAssignments().isEmpty()) {
            addCard(cards, new AiActionCard(
                    "ASSIGNMENT",
                    "Mở danh sách Bài tập",
                    "Xem toàn bộ bài tập đã giao & đã chấm",
                    "/profile/assignments"
            ));
        }

        if (cards.isEmpty() && asksOverview) {
            addCard(cards, new AiActionCard(
                    "WALLET",
                    "Mở Ví Time Credit",
                    "Khả dụng: " + formatTc(snapshot.walletBalance()) + " TC",
                    "/profile/wallet"
            ));
            addCard(cards, new AiActionCard(
                    "EXPLORE",
                    "Khám phá kỹ năng mới",
                    "Tìm mentor đang mở lịch trên HourLink",
                    "/(tabs)/explore"
            ));
        }

        return cards.values().stream().limit(3).toList();
    }

    // ─── Helpers ────────────────────────────────────────────────────────────────

    private List<SkillMatchItem> findMatchingSkills(UUID excludedUserId, String latestQuestion) {
        if (latestQuestion == null || latestQuestion.isBlank()) {
            return List.of();
        }
        String normalizedQ = normalize(latestQuestion);
        List<String> keywords = extractKeywords(normalizedQ);
        boolean wantsMentor = hasAnyPhrase(normalizedQ,
                "mentor", "goi y", "tim", "nguoi ho tro", "day", "ky nang", "kham pha", "hoc");

        List<Skill> publicSkills = skillRepository.findVisiblePublicSkillsExcludingUser(excludedUserId);
        if (publicSkills == null || publicSkills.isEmpty()) {
            return List.of();
        }

        record ScoredSkill(Skill skill, double primaryScore, double totalScore) {}

        List<ScoredSkill> scored = new ArrayList<>();
        for (Skill skill : publicSkills) {
            if (skill.getUser() == null) continue;
            String nameNorm = normalize(skill.getName());
            String catNorm = skill.getCategory() != null ? normalize(skill.getCategory().getName()) : "";
            String descNorm = normalize(skill.getDescription());
            String regionNorm = normalize(skill.getRegion());

            double primaryScore = 0.0;
            double secondaryScore = 0.0;
            for (String kw : keywords) {
                if (matchesToken(nameNorm, kw)) primaryScore += 6.0;
                else if (matchesToken(catNorm, kw)) primaryScore += 4.0;
                else if (matchesToken(descNorm, kw) || matchesToken(regionNorm, kw)) secondaryScore += 2.0;
            }
            double repBoost = skill.getUser().getReputationScore() * 0.1
                    + Math.min(skill.getUser().getCompletedSessions(), 20) * 0.02;
            scored.add(new ScoredSkill(skill, primaryScore, primaryScore + secondaryScore + repBoost));
        }

        boolean anyPrimaryMatch = scored.stream().anyMatch(s -> s.primaryScore() > 0.0);
        if (!anyPrimaryMatch && !wantsMentor) {
            return List.of();
        }

        return scored.stream()
                .filter(s -> anyPrimaryMatch ? s.primaryScore() > 0.0 : true)
                .sorted(Comparator.comparingDouble(ScoredSkill::totalScore).reversed())
                .limit(3)
                .map(s -> {
                    Skill sk = s.skill();
                    User mentor = sk.getUser();
                    return new SkillMatchItem(
                            sk.getId(),
                            sk.getName(),
                            sk.getCategory() != null ? sk.getCategory().getName() : null,
                            sk.getLevel() != null ? sk.getLevel().name() : null,
                            sk.getFormat() != null ? sk.getFormat().name() : null,
                            mentor.getId(),
                            safeText(mentor.getFullName(), "Mentor"),
                            round2(mentor.getReputationScore()),
                            mentor.getCompletedSessions(),
                            safeText(sk.getRegion(), safeText(mentor.getRegion(), null)),
                            s.primaryScore() > 0.0
                    );
                })
                .toList();
    }

    private UpcomingAppointmentItem toUpcomingItem(Appointment a, UUID currentUserId) {
        boolean isProvider = a.getProvider() != null && currentUserId.equals(a.getProvider().getId());
        User partner = isProvider ? a.getReceiver() : a.getProvider();
        return new UpcomingAppointmentItem(
                a.getId(),
                safeText(a.getTitle(), "Buổi học kỹ năng"),
                isProvider ? "MENTOR" : "LEARNER",
                partner != null ? safeText(partner.getFullName(), "Thành viên") : "Thành viên",
                a.getAppointmentDate(),
                a.getStartTime(),
                a.getEndTime(),
                a.getStatus(),
                a.getMeetingType() != null ? a.getMeetingType().name() : "ONLINE",
                a.getTimeCreditAmount() != null ? round2(a.getTimeCreditAmount()) : 0.0
        );
    }

    private AssignmentItem toLearnerAssignmentItem(Assignment a, Instant now) {
        boolean overdue = a.getDueAt() != null && a.getDueAt().isBefore(now);
        String skillName = a.getAppointment() != null && a.getAppointment().getSkill() != null
                ? a.getAppointment().getSkill().getName()
                : null;
        return new AssignmentItem(
                a.getId(),
                safeText(a.getTitle(), "Bài tập"),
                a.getStatus(),
                a.getDueAt(),
                overdue,
                a.getMentor() != null ? safeText(a.getMentor().getFullName(), "Mentor") : "Mentor",
                skillName,
                a.getLatestScore() != null ? round2(a.getLatestScore().doubleValue()) : null
        );
    }

    private AssignmentItem toMentorAssignmentItem(Assignment a, Instant now) {
        boolean overdue = a.getDueAt() != null && a.getDueAt().isBefore(now);
        String skillName = a.getAppointment() != null && a.getAppointment().getSkill() != null
                ? a.getAppointment().getSkill().getName()
                : null;
        return new AssignmentItem(
                a.getId(),
                safeText(a.getTitle(), "Bài tập"),
                a.getStatus(),
                a.getDueAt(),
                overdue,
                a.getLearner() != null ? safeText(a.getLearner().getFullName(), "Học viên") : "Học viên",
                skillName,
                a.getLatestScore() != null ? round2(a.getLatestScore().doubleValue()) : null
        );
    }

    private static void addCard(Map<String, AiActionCard> cards, AiActionCard card) {
        if (cards.size() >= 3) {
            return;
        }
        String key = card.route() + "|" + (card.params() != null ? card.params().toString() : "");
        cards.putIfAbsent(key, card);
    }

    private static List<String> extractKeywords(String normalizedQuestion) {
        List<String> result = new ArrayList<>();
        for (String token : normalizedQuestion.split("\\s+")) {
            if (token.length() < 2) continue;
            if (STOP_WORDS.contains(token)) continue;
            if (!result.contains(token)) {
                result.add(token);
            }
        }
        return result;
    }

    private static boolean matchesToken(String haystack, String keyword) {
        if (haystack == null || haystack.isEmpty()) return false;
        if (keyword.length() <= 3) {
            return (" " + haystack + " ").contains(" " + keyword + " ");
        }
        return haystack.contains(keyword);
    }

    static String normalize(String text) {
        if (text == null || text.isBlank()) return "";
        String decomposed = Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}", "")
                .replace('đ', 'd')
                .replaceAll("[^a-z0-9 ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    static boolean hasAnyPhrase(String normalized, String... phrases) {
        for (String phrase : phrases) {
            if (normalized.contains(phrase)) {
                return true;
            }
        }
        return false;
    }

    static boolean hasAnyWordOrPhrase(String normalized, String... terms) {
        for (String term : terms) {
            if (matchesToken(normalized, term)) {
                return true;
            }
        }
        return false;
    }

    static String formatInstant(Instant instant) {
        return instant != null ? DATE_TIME_FMT.format(instant) : "Không giới hạn";
    }

    static String formatTc(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }

    private static double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String safeText(String value, String fallback) {
        if (value == null || value.isBlank()) return fallback;
        return value.trim();
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return "";
        return value.length() <= maxLen ? value : value.substring(0, maxLen - 1) + "…";
    }
}
