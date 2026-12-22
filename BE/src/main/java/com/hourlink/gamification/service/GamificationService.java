package com.hourlink.gamification.service;

import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.repository.AppointmentRepository.AppointmentLeaderboardRow;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentRepository.LearnerAssignmentLeaderboardRow;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.community.repository.ActivityParticipantRepository;
import com.hourlink.community.repository.ActivityParticipantRepository.VolunteerLeaderboardRow;
import com.hourlink.gamification.dto.response.ClaimQuestResponse;
import com.hourlink.gamification.dto.response.GamificationSummaryResponse;
import com.hourlink.gamification.dto.response.GamificationSummaryResponse.WeeklyQuestItem;
import com.hourlink.gamification.dto.response.LeaderboardResponse;
import com.hourlink.gamification.dto.response.LeaderboardResponse.LeaderboardEntry;
import com.hourlink.gamification.entity.UserQuestClaim;
import com.hourlink.gamification.enums.LeaderboardPeriod;
import com.hourlink.gamification.enums.LeaderboardType;
import com.hourlink.gamification.enums.QuestCode;
import com.hourlink.gamification.repository.UserQuestClaimRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.time.temporal.WeekFields;
import java.util.*;
import java.util.stream.Collectors;

/**
 * GamificationService — Tính chuỗi tuần (Streaks), nhiệm vụ tuần (Quests) và Bảng Vinh danh Cộng đồng
 * hoàn toàn từ dữ liệu thật trong MySQL. Thưởng TC đi qua {@link WalletService#addQuestBonusCredit}
 * kèm idempotency_key để luôn bảo toàn bất biến sổ cái ví.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GamificationService {

    static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int TOP_LIMIT = 10;
    private static final int QUERY_LIMIT = 50;

    private final UserRepository userRepository;
    private final AppointmentRepository appointmentRepository;
    private final AssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final ActivityParticipantRepository participantRepository;
    private final UserQuestClaimRepository claimRepository;
    private final WalletService walletService;

    record StreakStats(int currentStreakWeeks, int longestStreakWeeks, boolean activeThisWeek, int activeWeeksCount) {}

    public GamificationSummaryResponse getMySummary() {
        User currentUser = getCurrentUser();
        return buildSummary(currentUser, LocalDate.now(BUSINESS_ZONE));
    }

    GamificationSummaryResponse buildSummary(User user, LocalDate today) {
        UUID userId = user.getId();
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate weekEnd = weekStart.plusDays(6);
        String periodKey = formatIsoWeekKey(weekStart);

        Instant weekStartInstant = weekStart.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant weekEndExclusive = weekEnd.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant();

        List<LocalDate> completedDates = safeList(appointmentRepository.findCompletedDatesByUserId(userId));
        List<Instant> onTimeSubmissions = safeList(submissionRepository.findOnTimeSubmittedAtByLearnerId(userId));
        List<Instant> passedOrGraded = safeList(assignmentRepository.findPassedOrGradedTimestampsByLearnerId(userId));
        List<Instant> confirmedActivities = safeList(participantRepository.findConfirmedTimestampsByUserId(userId));

        Set<LocalDate> activeMondays = new HashSet<>();
        for (LocalDate d : completedDates) {
            if (d != null) activeMondays.add(toMonday(d));
        }
        for (Instant ts : passedOrGraded) {
            if (ts != null) activeMondays.add(toMonday(ts.atZone(BUSINESS_ZONE).toLocalDate()));
        }
        StreakStats streak = computeStreakStats(activeMondays, weekStart);

        int completedSessionsThisWeek = (int) completedDates.stream()
                .filter(d -> d != null && !d.isBefore(weekStart) && !d.isAfter(weekEnd))
                .count();
        int onTimeSubsThisWeek = (int) onTimeSubmissions.stream()
                .filter(ts -> isInWindow(ts, weekStartInstant, weekEndExclusive))
                .count();
        int confirmedActivitiesThisWeek = (int) confirmedActivities.stream()
                .filter(ts -> isInWindow(ts, weekStartInstant, weekEndExclusive))
                .count();

        Set<String> claimedCodes = safeList(claimRepository.findByUser_IdAndPeriodKey(userId, periodKey))
                .stream()
                .map(UserQuestClaim::getQuestCode)
                .collect(Collectors.toSet());

        List<WeeklyQuestItem> quests = new ArrayList<>();
        int completedQuestsCount = 0;
        double earnedTc = 0.0;
        double maxTc = 0.0;

        for (QuestCode code : QuestCode.values()) {
            int rawProgress = switch (code) {
                case COMPLETE_SESSION -> completedSessionsThisWeek;
                case SUBMIT_ASSIGNMENT_ON_TIME -> onTimeSubsThisWeek;
                case JOIN_COMMUNITY_ACTIVITY -> confirmedActivitiesThisWeek;
            };
            int cappedProgress = Math.min(rawProgress, code.getTarget());
            boolean completed = rawProgress >= code.getTarget();
            boolean claimed = claimedCodes.contains(code.name());
            if (completed) completedQuestsCount++;
            if (claimed) earnedTc = round2(earnedTc + code.getRewardTc());
            maxTc = round2(maxTc + code.getRewardTc());

            quests.add(new WeeklyQuestItem(
                    code.name(),
                    code.getTitle(),
                    code.getDescription(),
                    cappedProgress,
                    code.getTarget(),
                    code.getRewardTc(),
                    completed,
                    claimed,
                    code.getActionRoute()
            ));
        }

        return new GamificationSummaryResponse(
                periodKey,
                weekStart,
                weekEnd,
                streak.currentStreakWeeks(),
                streak.longestStreakWeeks(),
                streak.activeThisWeek(),
                streak.activeWeeksCount(),
                completedQuestsCount,
                earnedTc,
                maxTc,
                quests
        );
    }

    @Transactional
    public ClaimQuestResponse claimQuest(String rawQuestCode) {
        QuestCode questCode = QuestCode.fromCode(rawQuestCode);
        User currentUser = getCurrentUser();
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String periodKey = formatIsoWeekKey(weekStart);

        Optional<UserQuestClaim> existing = claimRepository
                .findByUser_IdAndQuestCodeAndPeriodKey(currentUser.getId(), questCode.name(), periodKey);
        if (existing.isPresent()) {
            Wallet wallet = walletService.getWalletByUser(currentUser);
            return new ClaimQuestResponse(
                    questCode.name(),
                    periodKey,
                    questCode.getRewardTc(),
                    false,
                    round2(wallet.getBalance()),
                    buildSummary(currentUser, today)
            );
        }

        GamificationSummaryResponse currentSummary = buildSummary(currentUser, today);
        WeeklyQuestItem targetQuest = currentSummary.quests().stream()
                .filter(q -> questCode.name().equals(q.code()))
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_REQUEST, "Không tìm thấy nhiệm vụ tuần."));

        if (!targetQuest.completed()) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Bạn chưa hoàn thành nhiệm vụ tuần này để nhận thưởng.");
        }

        UserQuestClaim saved = claimRepository.saveAndFlush(UserQuestClaim.builder()
                .user(currentUser)
                .questCode(questCode.name())
                .periodKey(periodKey)
                .rewardTc(questCode.getRewardTc())
                .claimedAt(Instant.now())
                .build());

        UUID claimId = saved.getId() != null ? saved.getId() : currentUser.getId();
        Wallet updatedWallet = walletService.addQuestBonusCredit(
                currentUser,
                questCode.getRewardTc(),
                "Thưởng nhiệm vụ tuần (" + periodKey + "): " + questCode.getTitle(),
                claimId,
                questCode.name(),
                periodKey
        );

        return new ClaimQuestResponse(
                questCode.name(),
                periodKey,
                questCode.getRewardTc(),
                true,
                round2(updatedWallet.getBalance()),
                buildSummary(currentUser, today)
        );
    }

    public LeaderboardResponse getLeaderboard(LeaderboardPeriod period, LeaderboardType type) {
        User currentUser = getCurrentUser();
        LeaderboardPeriod safePeriod = period != null ? period : LeaderboardPeriod.MONTH;
        LeaderboardType safeType = type != null ? type : LeaderboardType.MENTOR;
        LocalDate today = LocalDate.now(BUSINESS_ZONE);

        LocalDate sinceDate = switch (safePeriod) {
            case WEEK -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> today.withDayOfMonth(1);
            case ALL -> null;
        };
        Instant sinceInstant = sinceDate != null ? sinceDate.atStartOfDay(BUSINESS_ZONE).toInstant() : null;
        String periodLabel = switch (safePeriod) {
            case WEEK -> "Tuần này (" + formatIsoWeekKey(sinceDate) + ")";
            case MONTH -> "Tháng " + today.getMonthValue() + "/" + today.getYear();
            case ALL -> "Tất cả thời gian";
        };

        List<LeaderboardEntry> ranked = switch (safeType) {
            case MENTOR -> buildMentorEntries(sinceDate, currentUser.getId());
            case LEARNER -> buildLearnerEntries(sinceDate, sinceInstant, currentUser.getId());
            case VOLUNTEER -> buildVolunteerEntries(sinceInstant, currentUser.getId());
        };

        List<LeaderboardEntry> top = ranked.stream().limit(TOP_LIMIT).toList();
        LeaderboardEntry myEntry = ranked.stream()
                .filter(LeaderboardEntry::currentUser)
                .findFirst()
                .orElse(null);

        return new LeaderboardResponse(safeType, safePeriod, periodLabel, top, myEntry);
    }

    private List<LeaderboardEntry> buildMentorEntries(LocalDate sinceDate, UUID currentUserId) {
        List<AppointmentLeaderboardRow> rows = safeList(
                appointmentRepository.findMentorLeaderboard(sinceDate, PageRequest.of(0, QUERY_LIMIT)));
        List<LeaderboardEntry> result = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            AppointmentLeaderboardRow row = rows.get(i);
            long sessions = row.getSessionCount() != null ? row.getSessionCount() : 0L;
            double hours = row.getTotalHours() != null ? round2(row.getTotalHours()) : 0.0;
            result.add(new LeaderboardEntry(
                    i + 1,
                    row.getUserId(),
                    safeText(row.getFullName(), "Mentor"),
                    row.getAvatarUrl(),
                    row.getRegion(),
                    row.getReputationScore() != null ? round2(row.getReputationScore()) : 0.0,
                    sessions,
                    hours,
                    sessions + " buổi",
                    formatTc(hours) + " giờ dạy",
                    currentUserId.equals(row.getUserId())
            ));
        }
        return result;
    }

    private List<LeaderboardEntry> buildLearnerEntries(LocalDate sinceDate, Instant sinceInstant, UUID currentUserId) {
        final class LearnerAcc {
            final UUID userId;
            String fullName;
            String avatarUrl;
            String region;
            double reputationScore;
            long sessions;
            long passedAssignments;
            double avgScore;

            LearnerAcc(UUID userId, String fullName, String avatarUrl, String region, double reputationScore) {
                this.userId = userId;
                this.fullName = fullName;
                this.avatarUrl = avatarUrl;
                this.region = region;
                this.reputationScore = reputationScore;
            }

            long totalMilestones() {
                return sessions + passedAssignments;
            }
        }

        Map<UUID, LearnerAcc> map = new LinkedHashMap<>();
        for (AppointmentLeaderboardRow row : safeList(
                appointmentRepository.findLearnerAppointmentLeaderboard(sinceDate, PageRequest.of(0, QUERY_LIMIT)))) {
            LearnerAcc acc = map.computeIfAbsent(row.getUserId(), id -> new LearnerAcc(
                    id,
                    safeText(row.getFullName(), "Học viên"),
                    row.getAvatarUrl(),
                    row.getRegion(),
                    row.getReputationScore() != null ? round2(row.getReputationScore()) : 0.0
            ));
            acc.sessions = row.getSessionCount() != null ? row.getSessionCount() : 0L;
        }
        for (LearnerAssignmentLeaderboardRow row : safeList(
                assignmentRepository.findLearnerAssignmentLeaderboard(sinceInstant))) {
            LearnerAcc acc = map.computeIfAbsent(row.getUserId(), id -> new LearnerAcc(
                    id,
                    safeText(row.getFullName(), "Học viên"),
                    row.getAvatarUrl(),
                    row.getRegion(),
                    row.getReputationScore() != null ? round2(row.getReputationScore()) : 0.0
            ));
            acc.passedAssignments = row.getPassedCount() != null ? row.getPassedCount() : 0L;
            acc.avgScore = row.getAvgScore() != null ? round2(row.getAvgScore()) : 0.0;
        }

        List<LearnerAcc> sorted = map.values().stream()
                .filter(acc -> acc.totalMilestones() > 0)
                .sorted((a, b) -> {
                    int cmpMilestones = Long.compare(b.totalMilestones(), a.totalMilestones());
                    if (cmpMilestones != 0) return cmpMilestones;
                    int cmpAvg = Double.compare(b.avgScore, a.avgScore);
                    if (cmpAvg != 0) return cmpAvg;
                    return Double.compare(b.reputationScore, a.reputationScore);
                })
                .limit(QUERY_LIMIT)
                .toList();

        List<LeaderboardEntry> result = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            LearnerAcc acc = sorted.get(i);
            long milestones = acc.totalMilestones();
            String secondary = acc.sessions + " buổi · " + acc.passedAssignments + " bài đạt";
            result.add(new LeaderboardEntry(
                    i + 1,
                    acc.userId,
                    acc.fullName,
                    acc.avatarUrl,
                    acc.region,
                    acc.reputationScore,
                    milestones,
                    acc.avgScore,
                    milestones + " mốc học",
                    secondary,
                    currentUserId.equals(acc.userId)
            ));
        }
        return result;
    }

    private List<LeaderboardEntry> buildVolunteerEntries(Instant sinceInstant, UUID currentUserId) {
        List<VolunteerLeaderboardRow> rows = safeList(
                participantRepository.findVolunteerLeaderboard(sinceInstant, PageRequest.of(0, QUERY_LIMIT)));
        List<LeaderboardEntry> result = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            VolunteerLeaderboardRow row = rows.get(i);
            long activities = row.getActivityCount() != null ? row.getActivityCount() : 0L;
            double hours = row.getTotalHours() != null ? round2(row.getTotalHours()) : 0.0;
            result.add(new LeaderboardEntry(
                    i + 1,
                    row.getUserId(),
                    safeText(row.getFullName(), "Tình nguyện viên"),
                    row.getAvatarUrl(),
                    row.getRegion(),
                    row.getReputationScore() != null ? round2(row.getReputationScore()) : 0.0,
                    activities,
                    hours,
                    formatTc(hours) + " giờ CĐ",
                    activities + " hoạt động",
                    currentUserId.equals(row.getUserId())
            ));
        }
        return result;
    }

    static StreakStats computeStreakStats(Set<LocalDate> activeWeekMondays, LocalDate currentWeekMonday) {
        if (activeWeekMondays == null || activeWeekMondays.isEmpty()) {
            return new StreakStats(0, 0, false, 0);
        }
        Set<LocalDate> normalized = activeWeekMondays.stream()
                .filter(Objects::nonNull)
                .map(GamificationService::toMonday)
                .collect(Collectors.toCollection(TreeSet::new));

        LocalDate thisMonday = toMonday(currentWeekMonday);
        boolean activeThisWeek = normalized.contains(thisMonday);

        int currentStreak = 0;
        LocalDate cursor = activeThisWeek
                ? thisMonday
                : (normalized.contains(thisMonday.minusWeeks(1)) ? thisMonday.minusWeeks(1) : null);
        while (cursor != null && normalized.contains(cursor)) {
            currentStreak++;
            cursor = cursor.minusWeeks(1);
        }

        int longestStreak = 0;
        int run = 0;
        LocalDate prev = null;
        for (LocalDate monday : normalized) {
            if (prev != null && prev.plusWeeks(1).equals(monday)) {
                run++;
            } else {
                run = 1;
            }
            if (run > longestStreak) {
                longestStreak = run;
            }
            prev = monday;
        }

        return new StreakStats(currentStreak, longestStreak, activeThisWeek, normalized.size());
    }

    static String formatIsoWeekKey(LocalDate date) {
        WeekFields wf = WeekFields.ISO;
        int week = date.get(wf.weekOfWeekBasedYear());
        int year = date.get(wf.weekBasedYear());
        return String.format("%d-W%02d", year, week);
    }

    private static LocalDate toMonday(LocalDate date) {
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private static boolean isInWindow(Instant ts, Instant startInclusive, Instant endExclusive) {
        return ts != null && !ts.isBefore(startInclusive) && ts.isBefore(endExclusive);
    }

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }

    private static <T> List<T> safeList(List<T> input) {
        return input == null ? List.of() : input;
    }

    private static double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String formatTc(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }

    private static String safeText(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }
}
