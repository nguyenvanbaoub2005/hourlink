package com.hourlink.admin.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse;
import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse.CriterionItem;
import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse.CriterionScoreItem;
import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse.SubmissionItem;
import com.hourlink.admin.dto.response.AdminAssignmentOverviewResponse;
import com.hourlink.admin.dto.response.AdminAssignmentOverviewResponse.GradeDistributionItem;
import com.hourlink.admin.dto.response.AdminAssignmentOverviewResponse.PendingAlertItem;
import com.hourlink.admin.dto.response.AdminAssignmentResponse;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.assignment.dto.request.AttachmentDto;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentCriterion;
import com.hourlink.assignment.entity.AssignmentSubmission;
import com.hourlink.assignment.entity.SubmissionCriterionScore;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.repository.AssignmentCriterionRepository;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.assignment.repository.SubmissionCriterionScoreRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import jakarta.persistence.criteria.JoinType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminAssignmentService {

    private static final Duration PENDING_ALERT_THRESHOLD = Duration.ofDays(7);
    private static final int MAX_PENDING_ALERTS = 10;
    private static final BigDecimal DEFAULT_PASSING_SCORE = new BigDecimal("5.00");

    private final AssignmentRepository assignmentRepository;
    private final AssignmentCriterionRepository criterionRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final SubmissionCriterionScoreRepository criterionScoreRepository;
    private final ObjectMapper objectMapper;

    public AdminAssignmentOverviewResponse getOverview() {
        List<Assignment> active = assignmentRepository.findAllActiveWithDetails();
        List<AssignmentSubmission> submissions = active.isEmpty()
                ? List.of()
                : submissionRepository.findAllByAssignment_IdIn(
                        active.stream().map(Assignment::getId).toList()
                );
        return computeOverview(active, submissions, Instant.now());
    }

    AdminAssignmentOverviewResponse computeOverview(
            List<Assignment> assignments,
            List<AssignmentSubmission> submissions,
            Instant now
    ) {
        List<Assignment> safeAssignments = assignments != null
                ? assignments.stream().filter(a -> a != null && !a.isDeleted()).toList()
                : List.of();
        List<AssignmentSubmission> safeSubmissions = submissions != null
                ? submissions.stream().filter(Objects::nonNull).toList()
                : List.of();

        long total = safeAssignments.size();
        long requiredCount = 0;
        long gradedCount = 0;
        long passedCount = 0;
        long needsRevisionCount = 0;
        long failedCount = 0;
        long waitingGradeCount = 0;
        long notSubmittedCount = 0;
        long overdueCount = 0;

        BigDecimal scoreSum = BigDecimal.ZERO;

        long excellentCount = 0;
        long goodCount = 0;
        long fairCount = 0;
        long passCount = 0;
        long needsWorkCount = 0;

        List<Assignment> pendingOver7DaysList = new ArrayList<>();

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
                        pendingOver7DaysList.add(a);
                    }
                }
                case ASSIGNED -> notSubmittedCount++;
            }

            if (isOverdue(a, now)) {
                overdueCount++;
            }

            if (a.getLatestScore() != null) {
                BigDecimal sc = a.getLatestScore().setScale(2, RoundingMode.HALF_UP);
                gradedCount++;
                scoreSum = scoreSum.add(sc);

                String label = resolveGradeBucketLabel(a, sc);
                switch (label) {
                    case "Xuất sắc" -> excellentCount++;
                    case "Giỏi" -> goodCount++;
                    case "Khá" -> fairCount++;
                    case "Đạt" -> passCount++;
                    default -> needsWorkCount++;
                }
            }
        }

        Double averageScore = gradedCount > 0
                ? scoreSum.divide(BigDecimal.valueOf(gradedCount), 2, RoundingMode.HALF_UP).doubleValue()
                : null;
        Double passRatePercent = gradedCount > 0 ? percent(passedCount, gradedCount) : null;
        Double failOrRevisionRatePercent = gradedCount > 0
                ? percent(failedCount + needsRevisionCount, gradedCount)
                : null;
        Double overdueRatePercent = total > 0 ? percent(overdueCount, total) : null;

        long totalSubmissions = safeSubmissions.size();
        long lateSubmissions = 0;
        double totalGradingMinutes = 0;
        long timedGradedSubmissions = 0;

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

        Double onTimeRatePercent = totalSubmissions > 0
                ? percent(totalSubmissions - lateSubmissions, totalSubmissions)
                : null;
        Double avgGradingHours = timedGradedSubmissions > 0
                ? BigDecimal.valueOf(totalGradingMinutes / (timedGradedSubmissions * 60.0))
                        .setScale(1, RoundingMode.HALF_UP)
                        .doubleValue()
                : null;

        List<GradeDistributionItem> gradeDistribution = List.of(
                buildBucket("EXCELLENT", "Xuất sắc", excellentCount, gradedCount, "#10b981"),
                buildBucket("GOOD", "Giỏi", goodCount, gradedCount, "#22c55e"),
                buildBucket("FAIR", "Khá", fairCount, gradedCount, "#3b82f6"),
                buildBucket("PASS", "Đạt", passCount, gradedCount, "#0ea5e9"),
                buildBucket("NEEDS_WORK", "Cần cải thiện", needsWorkCount, gradedCount, "#f59e0b")
        );

        pendingOver7DaysList.sort(Comparator.comparing(Assignment::getLatestSubmittedAt));
        List<PendingAlertItem> pendingOver7Days = pendingOver7DaysList.stream()
                .limit(MAX_PENDING_ALERTS)
                .map(a -> new PendingAlertItem(
                        a.getId(),
                        a.getTitle(),
                        resolveSkillName(a),
                        a.getMentor() != null ? a.getMentor().getFullName() : "",
                        a.getMentor() != null ? a.getMentor().getEmail() : "",
                        a.getLearner() != null ? a.getLearner().getFullName() : "",
                        a.getLatestSubmittedAt(),
                        Math.max(0L, Duration.between(a.getLatestSubmittedAt(), now).toDays())
                ))
                .toList();

        return new AdminAssignmentOverviewResponse(
                total,
                requiredCount,
                gradedCount,
                passedCount,
                needsRevisionCount,
                failedCount,
                waitingGradeCount,
                notSubmittedCount,
                overdueCount,
                pendingOver7DaysList.size(),
                averageScore,
                passRatePercent,
                failOrRevisionRatePercent,
                overdueRatePercent,
                onTimeRatePercent,
                avgGradingHours,
                gradeDistribution,
                pendingOver7Days,
                now
        );
    }

    public Page<AdminAssignmentResponse> getAssignments(
            String search,
            AssignmentStatus status,
            AssignmentType type,
            Boolean overdueOnly,
            Boolean pendingOver7DaysOnly,
            Pageable pageable
    ) {
        Instant now = Instant.now();
        Specification<Assignment> spec = Specification.where((root, query, cb) -> cb.isFalse(root.get("deleted")));

        if (search != null && !search.isBlank()) {
            String keyword = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> {
                var mentor = root.join("mentor", JoinType.LEFT);
                var learner = root.join("learner", JoinType.LEFT);
                var appointment = root.join("appointment", JoinType.LEFT);
                var skill = appointment.join("skill", JoinType.LEFT);
                if (query != null) {
                    query.distinct(true);
                }
                return cb.or(
                        cb.like(cb.lower(root.get("title")), keyword),
                        cb.like(cb.lower(mentor.get("fullName")), keyword),
                        cb.like(cb.lower(mentor.get("email")), keyword),
                        cb.like(cb.lower(learner.get("fullName")), keyword),
                        cb.like(cb.lower(learner.get("email")), keyword),
                        cb.like(cb.lower(appointment.get("title")), keyword),
                        cb.like(cb.lower(skill.get("name")), keyword)
                );
            });
        }

        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }

        if (type != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("assignmentType"), type));
        }

        if (Boolean.TRUE.equals(overdueOnly)) {
            spec = spec.and((root, query, cb) -> cb.and(
                    cb.isNotNull(root.get("dueAt")),
                    cb.lessThan(root.get("dueAt"), now),
                    root.get("status").in(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION)
            ));
        }

        if (Boolean.TRUE.equals(pendingOver7DaysOnly)) {
            Instant cutoff = now.minus(PENDING_ALERT_THRESHOLD);
            spec = spec.and((root, query, cb) -> cb.and(
                    cb.equal(root.get("status"), AssignmentStatus.SUBMITTED),
                    cb.isNotNull(root.get("latestSubmittedAt")),
                    cb.lessThan(root.get("latestSubmittedAt"), cutoff)
            ));
        }

        return assignmentRepository.findAll(spec, pageable).map(a -> toSummary(a, now));
    }

    public AdminAssignmentDetailResponse getAssignmentDetail(UUID id) {
        Assignment assignment = assignmentRepository.findByIdAndDeletedFalse(id)
                .orElseThrow(() -> new AppException(ErrorCode.ASSIGNMENT_NOT_FOUND));

        List<AssignmentCriterion> criteria = criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(id);
        List<AssignmentSubmission> submissions = submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(id);

        Map<UUID, List<CriterionScoreItem>> scoresBySubmission = Map.of();
        if (!submissions.isEmpty()) {
            List<UUID> submissionIds = submissions.stream().map(AssignmentSubmission::getId).toList();
            List<SubmissionCriterionScore> allScores = criterionScoreRepository
                    .findAllBySubmission_IdInOrderByCreatedAtAsc(submissionIds);
            scoresBySubmission = allScores.stream()
                    .filter(s -> s.getSubmission() != null && s.getSubmission().getId() != null)
                    .collect(Collectors.groupingBy(
                            s -> s.getSubmission().getId(),
                            Collectors.mapping(
                                    s -> new CriterionScoreItem(
                                            s.getId(),
                                            s.getCriterionNameSnapshot(),
                                            s.getCriterionMaxScoreSnapshot(),
                                            s.getScore(),
                                            s.getComment()
                                    ),
                                    Collectors.toList()
                            )
                    ));
        }

        List<CriterionItem> criterionItems = criteria.stream()
                .map(c -> new CriterionItem(
                        c.getId(),
                        c.getOrderIndex(),
                        c.getName(),
                        c.getDescription(),
                        c.getMaxScore()
                ))
                .toList();

        Map<UUID, List<CriterionScoreItem>> finalScoresMap = scoresBySubmission;
        List<SubmissionItem> submissionItems = submissions.stream()
                .map(s -> new SubmissionItem(
                        s.getId(),
                        s.getAttemptNo(),
                        s.getContent(),
                        s.getSubmissionLink(),
                        readAttachmentsJson(s.getAttachmentsJson()),
                        s.getSubmittedAt(),
                        s.isLate(),
                        s.getRawScore(),
                        s.getScore(),
                        s.getGradeLabel(),
                        s.getResultStatus(),
                        s.getStrengths(),
                        s.getImprovements(),
                        s.getMentorFeedback(),
                        s.getGradedAt(),
                        finalScoresMap.getOrDefault(s.getId(), List.of())
                ))
                .toList();

        return new AdminAssignmentDetailResponse(
                toSummary(assignment, Instant.now()),
                assignment.getDescription(),
                assignment.isAllowLateSubmission(),
                readAttachmentsJson(assignment.getPromptAttachmentsJson()),
                criterionItems,
                submissionItems
        );
    }

    private AdminAssignmentResponse toSummary(Assignment a, Instant now) {
        Appointment appt = a.getAppointment();
        return new AdminAssignmentResponse(
                a.getId(),
                appt != null ? appt.getId() : null,
                appt != null ? appt.getTitle() : null,
                appt != null && appt.getStatus() != null ? appt.getStatus().name() : null,
                resolveSkillName(a),
                resolveCategoryName(a),
                a.getMentor() != null ? a.getMentor().getId() : null,
                a.getMentor() != null ? a.getMentor().getFullName() : "",
                a.getMentor() != null ? a.getMentor().getEmail() : "",
                a.getLearner() != null ? a.getLearner().getId() : null,
                a.getLearner() != null ? a.getLearner().getFullName() : "",
                a.getLearner() != null ? a.getLearner().getEmail() : "",
                a.getTitle(),
                a.getAssignmentType(),
                a.isRequired(),
                a.getGradingMode(),
                a.getMaxScore(),
                a.getPassingScore(),
                a.getAttemptCount(),
                a.getMaxAttempts(),
                a.getStatus(),
                a.getLatestRawScore(),
                a.getLatestScore(),
                a.getLatestGradeLabel(),
                a.getDueAt(),
                isOverdue(a, now),
                a.getLatestSubmittedAt(),
                a.getLatestGradedAt(),
                a.getCreatedAt()
        );
    }

    private boolean isOverdue(Assignment a, Instant now) {
        AssignmentStatus st = a.getStatus() != null ? a.getStatus() : AssignmentStatus.ASSIGNED;
        return a.getDueAt() != null
                && now.isAfter(a.getDueAt())
                && (st == AssignmentStatus.ASSIGNED || st == AssignmentStatus.NEEDS_REVISION);
    }

    private String resolveGradeBucketLabel(Assignment a, BigDecimal score) {
        if (a.getLatestGradeLabel() != null && !a.getLatestGradeLabel().isBlank()) {
            return a.getLatestGradeLabel().trim();
        }
        BigDecimal passing = a.getPassingScore() != null ? a.getPassingScore() : DEFAULT_PASSING_SCORE;
        if (score.compareTo(passing) < 0) return "Cần cải thiện";
        if (score.compareTo(new BigDecimal("9.00")) >= 0) return "Xuất sắc";
        if (score.compareTo(new BigDecimal("8.00")) >= 0) return "Giỏi";
        if (score.compareTo(new BigDecimal("6.50")) >= 0) return "Khá";
        return "Đạt";
    }

    private GradeDistributionItem buildBucket(String key, String label, long count, long gradedTotal, String color) {
        return new GradeDistributionItem(
                key,
                label,
                count,
                gradedTotal > 0 ? percent(count, gradedTotal) : 0.0,
                color
        );
    }

    private double percent(long numerator, long denominator) {
        if (denominator <= 0) return 0.0;
        return BigDecimal.valueOf(numerator)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(denominator), 1, RoundingMode.HALF_UP)
                .doubleValue();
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

    private List<AttachmentDto> readAttachmentsJson(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            log.warn("Không thể đọc attachments JSON ở AdminAssignmentService: {}", ex.getMessage());
            return List.of();
        }
    }
}
