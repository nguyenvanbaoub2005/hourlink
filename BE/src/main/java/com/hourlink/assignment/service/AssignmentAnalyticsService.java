package com.hourlink.assignment.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse.GradeBucket;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse.PortfolioHighlightItem;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse.ScoreTrendPoint;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse.SkillBreakdownItem;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentSubmission;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * AssignmentAnalyticsService — Tổng hợp thống kê tiến bộ học tập & hiệu quả hướng dẫn
 * từ dữ liệu bài tập / lượt nộp thật trong cơ sở dữ liệu (không N+1, không mock).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AssignmentAnalyticsService {

    static final String ROLE_LEARNER = "LEARNER";
    static final String ROLE_MENTOR = "MENTOR";
    private static final int MAX_TREND_POINTS = 10;
    private static final int MAX_HIGHLIGHTS = 6;
    private static final Duration PENDING_ALERT_THRESHOLD = Duration.ofDays(7);
    private static final BigDecimal HUNDRED = new BigDecimal("100.00");
    private static final BigDecimal DEFAULT_PASSING_SCORE = new BigDecimal("5.00");

    private final AssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final UserRepository userRepository;

    public AssignmentAnalyticsResponse getMyAnalytics(String roleParam) {
        User currentUser = getCurrentUser();
        String role = ROLE_MENTOR.equalsIgnoreCase(roleParam != null ? roleParam.trim() : "")
                ? ROLE_MENTOR
                : ROLE_LEARNER;

        List<Assignment> assignments = ROLE_MENTOR.equals(role)
                ? assignmentRepository.findAllWithDetailsByMentorId(currentUser.getId())
                : assignmentRepository.findAllWithDetailsByLearnerId(currentUser.getId());

        List<AssignmentSubmission> submissions = assignments.isEmpty()
                ? List.of()
                : submissionRepository.findAllByAssignment_IdIn(
                        assignments.stream().map(Assignment::getId).toList()
                );

        return computeAnalytics(role, assignments, submissions, Instant.now());
    }

    /**
     * Hàm tính toán thuần (package-private) để dễ dàng kiểm thử đơn vị mọi kịch bản biên.
     */
    AssignmentAnalyticsResponse computeAnalytics(
            String role,
            List<Assignment> assignments,
            List<AssignmentSubmission> submissions,
            Instant now
    ) {
        String normalizedRole = ROLE_MENTOR.equalsIgnoreCase(role) ? ROLE_MENTOR : ROLE_LEARNER;
        List<Assignment> safeAssignments = assignments != null
                ? assignments.stream().filter(a -> a != null && !a.isDeleted()).toList()
                : List.of();
        List<AssignmentSubmission> safeSubmissions = submissions != null
                ? submissions.stream().filter(Objects::nonNull).toList()
                : List.of();

        int total = safeAssignments.size();
        int requiredCount = 0;
        int gradedCount = 0;
        int passedCount = 0;
        int needsRevisionCount = 0;
        int failedCount = 0;
        int waitingGradeCount = 0;
        int notSubmittedCount = 0;
        int overdueCount = 0;
        int pendingOver7Days = 0;

        BigDecimal scoreSum = BigDecimal.ZERO;
        BigDecimal bestScore = null;

        int excellentCount = 0;
        int goodCount = 0;
        int fairCount = 0;
        int passCount = 0;
        int needsWorkCount = 0;

        List<Assignment> gradedList = new ArrayList<>();
        List<Assignment> passedGradedList = new ArrayList<>();
        Map<String, SkillAccumulator> skillMap = new LinkedHashMap<>();

        for (Assignment a : safeAssignments) {
            if (a.isRequired()) {
                requiredCount++;
            }

            AssignmentStatus st = a.getStatus() != null ? a.getStatus() : AssignmentStatus.ASSIGNED;
            switch (st) {
                case PASSED -> passedCount++;
                case NEEDS_REVISION -> needsRevisionCount++;
                case FAILED -> failedCount++;
                case SUBMITTED -> {
                    waitingGradeCount++;
                    if (a.getLatestSubmittedAt() != null
                            && Duration.between(a.getLatestSubmittedAt(), now).compareTo(PENDING_ALERT_THRESHOLD) > 0) {
                        pendingOver7Days++;
                    }
                }
                case ASSIGNED -> notSubmittedCount++;
            }

            boolean isOverdue = a.getDueAt() != null
                    && now.isAfter(a.getDueAt())
                    && (st == AssignmentStatus.ASSIGNED || st == AssignmentStatus.NEEDS_REVISION);
            if (isOverdue) {
                overdueCount++;
            }

            String skillName = resolveSkillName(a);
            String categoryName = resolveCategoryName(a);
            SkillAccumulator acc = skillMap.computeIfAbsent(
                    skillName,
                    k -> new SkillAccumulator(skillName, categoryName)
            );
            acc.totalCount++;
            if (acc.categoryName == null && categoryName != null) {
                acc.categoryName = categoryName;
            }
            if (st == AssignmentStatus.PASSED) {
                acc.passedCount++;
            }

            if (a.getLatestScore() != null) {
                BigDecimal sc = a.getLatestScore().setScale(2, RoundingMode.HALF_UP);
                gradedCount++;
                gradedList.add(a);
                scoreSum = scoreSum.add(sc);
                if (bestScore == null || sc.compareTo(bestScore) > 0) {
                    bestScore = sc;
                }
                acc.gradedCount++;
                acc.scoreSum = acc.scoreSum.add(sc);

                if (st == AssignmentStatus.PASSED) {
                    passedGradedList.add(a);
                }

                String label = a.getLatestGradeLabel() != null && !a.getLatestGradeLabel().isBlank()
                        ? a.getLatestGradeLabel().trim()
                        : AssignmentService.resolveGradeLabel(
                                sc,
                                a.getPassingScore() != null ? a.getPassingScore() : DEFAULT_PASSING_SCORE,
                                st == AssignmentStatus.FAILED
                        );
                switch (label) {
                    case "Xuất sắc" -> excellentCount++;
                    case "Giỏi" -> goodCount++;
                    case "Khá" -> fairCount++;
                    case "Đạt" -> passCount++;
                    default -> needsWorkCount++;
                }
            }
        }

        BigDecimal avgScore = gradedCount > 0
                ? scoreSum.divide(BigDecimal.valueOf(gradedCount), 2, RoundingMode.HALF_UP)
                : null;
        String avgGradeLabel = avgScore != null
                ? AssignmentService.resolveGradeLabel(
                        avgScore,
                        DEFAULT_PASSING_SCORE,
                        avgScore.compareTo(DEFAULT_PASSING_SCORE) < 0
                )
                : null;
        BigDecimal passRatePercent = gradedCount > 0
                ? calcPercent(passedCount, gradedCount)
                : null;

        // Tính tỷ lệ nộp đúng hạn & thời gian chấm TB từ danh sách lượt nộp thật
        int totalSubmissions = safeSubmissions.size();
        int lateSubmissions = 0;
        double totalGradingMinutes = 0;
        int timedGradedSubmissions = 0;

        for (AssignmentSubmission s : safeSubmissions) {
            if (s.isLate()) {
                lateSubmissions++;
            }
            if (s.getSubmittedAt() != null && s.getGradedAt() != null) {
                long minutes = Duration.between(s.getSubmittedAt(), s.getGradedAt()).toMinutes();
                if (minutes >= 0) {
                    totalGradingMinutes += minutes;
                    timedGradedSubmissions++;
                }
            }
        }

        BigDecimal onTimeRatePercent = totalSubmissions > 0
                ? calcPercent(totalSubmissions - lateSubmissions, totalSubmissions)
                : null;
        BigDecimal avgGradingHours = timedGradedSubmissions > 0
                ? BigDecimal.valueOf(totalGradingMinutes / (timedGradedSubmissions * 60.0))
                        .setScale(1, RoundingMode.HALF_UP)
                : null;

        // Sắp xếp các bài đã chấm theo thời điểm chấm tăng dần (fallback createdAt)
        gradedList.sort(Comparator
                .comparing(this::sortTimeForGraded, Comparator.nullsFirst(Comparator.naturalOrder()))
                .thenComparing(Assignment::getTitle, Comparator.nullsLast(Comparator.naturalOrder())));

        BigDecimal latestScore = null;
        BigDecimal scoreDelta = null;
        if (!gradedList.isEmpty()) {
            latestScore = gradedList.get(gradedList.size() - 1).getLatestScore()
                    .setScale(2, RoundingMode.HALF_UP);
            if (gradedList.size() >= 2) {
                BigDecimal previousScore = gradedList.get(gradedList.size() - 2).getLatestScore()
                        .setScale(2, RoundingMode.HALF_UP);
                scoreDelta = latestScore.subtract(previousScore).setScale(2, RoundingMode.HALF_UP);
            }
        }

        int trendStart = Math.max(0, gradedList.size() - MAX_TREND_POINTS);
        List<ScoreTrendPoint> scoreTrend = gradedList.subList(trendStart, gradedList.size()).stream()
                .map(a -> ScoreTrendPoint.builder()
                        .assignmentId(a.getId())
                        .title(a.getTitle())
                        .skillName(resolveSkillName(a))
                        .score(a.getLatestScore().setScale(2, RoundingMode.HALF_UP))
                        .gradeLabel(a.getLatestGradeLabel())
                        .status(a.getStatus())
                        .gradedAt(sortTimeForGraded(a))
                        .build())
                .toList();

        List<GradeBucket> gradeDistribution = List.of(
                buildBucket("EXCELLENT", "Xuất sắc", excellentCount, gradedCount, "#059669"),
                buildBucket("GOOD", "Giỏi", goodCount, gradedCount, "#16A34A"),
                buildBucket("FAIR", "Khá", fairCount, gradedCount, "#2563EB"),
                buildBucket("PASS", "Đạt", passCount, gradedCount, "#0284C7"),
                buildBucket("NEEDS_WORK", "Cần cải thiện", needsWorkCount, gradedCount, "#D97706")
        );

        List<SkillBreakdownItem> skillBreakdown = skillMap.values().stream()
                .map(acc -> {
                    BigDecimal skillAvg = acc.gradedCount > 0
                            ? acc.scoreSum.divide(BigDecimal.valueOf(acc.gradedCount), 2, RoundingMode.HALF_UP)
                            : null;
                    String skillLabel = skillAvg != null
                            ? AssignmentService.resolveGradeLabel(
                                    skillAvg,
                                    DEFAULT_PASSING_SCORE,
                                    skillAvg.compareTo(DEFAULT_PASSING_SCORE) < 0
                            )
                            : null;
                    return SkillBreakdownItem.builder()
                            .skillName(acc.skillName)
                            .categoryName(acc.categoryName)
                            .totalCount(acc.totalCount)
                            .gradedCount(acc.gradedCount)
                            .passedCount(acc.passedCount)
                            .averageScore(skillAvg)
                            .passRatePercent(acc.gradedCount > 0 ? calcPercent(acc.passedCount, acc.gradedCount) : null)
                            .averageGradeLabel(skillLabel)
                            .build();
                })
                .sorted(Comparator
                        .comparingInt(SkillBreakdownItem::getGradedCount).reversed()
                        .thenComparing(Comparator.comparingInt(SkillBreakdownItem::getTotalCount).reversed())
                        .thenComparing(
                                SkillBreakdownItem::getAverageScore,
                                Comparator.nullsLast(Comparator.reverseOrder())
                        )
                        .thenComparing(SkillBreakdownItem::getSkillName))
                .toList();

        passedGradedList.sort(Comparator
                .comparing(Assignment::getLatestScore, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(this::sortTimeForGraded, Comparator.nullsLast(Comparator.reverseOrder())));

        List<PortfolioHighlightItem> highlights = passedGradedList.stream()
                .limit(MAX_HIGHLIGHTS)
                .map(a -> {
                    User partner = ROLE_MENTOR.equals(normalizedRole) ? a.getLearner() : a.getMentor();
                    return PortfolioHighlightItem.builder()
                            .assignmentId(a.getId())
                            .title(a.getTitle())
                            .skillName(resolveSkillName(a))
                            .partnerName(partner != null ? partner.getFullName() : "")
                            .score(a.getLatestScore().setScale(2, RoundingMode.HALF_UP))
                            .gradeLabel(a.getLatestGradeLabel())
                            .gradedAt(sortTimeForGraded(a))
                            .build();
                })
                .toList();

        return AssignmentAnalyticsResponse.builder()
                .role(normalizedRole)
                .totalAssignments(total)
                .requiredAssignments(requiredCount)
                .gradedCount(gradedCount)
                .passedCount(passedCount)
                .needsRevisionCount(needsRevisionCount)
                .failedCount(failedCount)
                .waitingGradeCount(waitingGradeCount)
                .notSubmittedCount(notSubmittedCount)
                .overdueCount(overdueCount)
                .averageScore(avgScore)
                .averageGradeLabel(avgGradeLabel)
                .passRatePercent(passRatePercent)
                .totalSubmissions(totalSubmissions)
                .lateSubmissions(lateSubmissions)
                .onTimeRatePercent(onTimeRatePercent)
                .bestScore(bestScore)
                .latestScore(latestScore)
                .scoreDelta(scoreDelta)
                .avgGradingHours(avgGradingHours)
                .pendingGradeOver7DaysCount(pendingOver7Days)
                .gradeDistribution(gradeDistribution)
                .scoreTrend(scoreTrend)
                .skillBreakdown(skillBreakdown)
                .highlights(highlights)
                .build();
    }

    private GradeBucket buildBucket(String key, String label, int count, int gradedTotal, String color) {
        return GradeBucket.builder()
                .key(key)
                .label(label)
                .count(count)
                .percent(gradedTotal > 0 ? calcPercent(count, gradedTotal) : BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP))
                .color(color)
                .build();
    }

    private BigDecimal calcPercent(int numerator, int denominator) {
        if (denominator <= 0) {
            return BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);
        }
        return BigDecimal.valueOf(numerator)
                .multiply(HUNDRED)
                .divide(BigDecimal.valueOf(denominator), 1, RoundingMode.HALF_UP);
    }

    private Instant sortTimeForGraded(Assignment a) {
        if (a.getLatestGradedAt() != null) return a.getLatestGradedAt();
        if (a.getLatestSubmittedAt() != null) return a.getLatestSubmittedAt();
        return a.getCreatedAt();
    }

    private String resolveSkillName(Assignment a) {
        Appointment appt = a.getAppointment();
        if (appt != null) {
            if (appt.getSkill() != null && appt.getSkill().getName() != null && !appt.getSkill().getName().isBlank()) {
                return appt.getSkill().getName().trim();
            }
            if (appt.getTitle() != null && !appt.getTitle().isBlank()) {
                return appt.getTitle().trim();
            }
        }
        return "Kỹ năng khác";
    }

    private String resolveCategoryName(Assignment a) {
        Appointment appt = a.getAppointment();
        if (appt != null && appt.getSkill() != null && appt.getSkill().getCategory() != null) {
            String name = appt.getSkill().getCategory().getName();
            if (name != null && !name.isBlank()) {
                return name.trim();
            }
        }
        return null;
    }

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }

    private static final class SkillAccumulator {
        final String skillName;
        String categoryName;
        int totalCount;
        int gradedCount;
        int passedCount;
        BigDecimal scoreSum = BigDecimal.ZERO;

        SkillAccumulator(String skillName, String categoryName) {
            this.skillName = skillName;
            this.categoryName = categoryName;
        }
    }
}
