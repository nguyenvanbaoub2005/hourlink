package com.hourlink.assignment.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.entity.AppointmentCompletion;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentCompletionRepository;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.dto.request.*;
import com.hourlink.assignment.dto.response.*;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentCriterion;
import com.hourlink.assignment.entity.AssignmentSubmission;
import com.hourlink.assignment.entity.SubmissionCriterionScore;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
import com.hourlink.assignment.repository.AssignmentCriterionRepository;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.assignment.repository.SubmissionCriterionScoreRepository;
import com.hourlink.chat.repository.UserBlockRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.service.CloudinaryService;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * AssignmentService — Nghiệp vụ Giao bài tập & Chấm điểm (gắn 1-N với Appointment).
 * Tách biệt hoàn toàn khỏi Time Credit, Rating và không tự cấp chứng nhận.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AssignmentService {

    static final int MAX_ASSIGNMENTS_PER_APPOINTMENT = 20;
    static final int MIN_CRITERIA_COUNT = 2;
    static final int MAX_CRITERIA_COUNT = 6;
    static final int MAX_ATTACHMENTS = 10;
    static final long MAX_IMAGE_DOC_FILE_SIZE = 10L * 1024 * 1024; // 10MB (khớp Cloudinary Free image/raw)
    static final long MAX_MEDIA_FILE_SIZE = 50L * 1024 * 1024; // 50MB (Cloudinary Free video hỗ trợ tới 100MB)
    static final int MAX_ATTEMPTS_ABSOLUTE_CAP = 20;
    static final Duration REGRADE_WINDOW = Duration.ofHours(24);
    static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    static final BigDecimal MIN_MAX_SCORE = new BigDecimal("1.00");
    static final BigDecimal MIN_CRITERION_MAX_SCORE = new BigDecimal("0.50");
    static final BigDecimal MAX_ALLOWED_SCORE = new BigDecimal("1000.00");
    static final BigDecimal DEFAULT_MAX_SCORE = new BigDecimal("10.00");
    static final BigDecimal DEFAULT_PASSING_SCORE = new BigDecimal("5.00");
    static final BigDecimal TEN = new BigDecimal("10.00");

    private static final Set<AppointmentStatus> ASSIGNABLE_APPOINTMENT_STATUSES = Set.of(
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.UPCOMING,
            AppointmentStatus.IN_PROGRESS,
            AppointmentStatus.COMPLETED
    );

    private static final Set<AppointmentStatus> CLOSED_APPOINTMENT_STATUSES = Set.of(
            AppointmentStatus.CANCELLED,
            AppointmentStatus.DISPUTED
    );

    private static final Set<String> ALLOWED_IMAGE_MIME = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"
    );
    private static final Set<String> ALLOWED_DOC_MIME = Set.of(
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/zip",
            "application/x-zip-compressed"
    );
    private static final Set<String> ALLOWED_VIDEO_MIME = Set.of(
            "video/mp4", "video/quicktime", "video/webm", "video/x-m4v"
    );
    private static final Set<String> ALLOWED_AUDIO_MIME = Set.of(
            "audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a",
            "audio/wav", "audio/x-wav", "audio/webm", "audio/aac"
    );
    private static final Set<String> ALLOWED_IMAGE_EXT = Set.of("jpg", "jpeg", "png", "gif", "webp");
    private static final Set<String> ALLOWED_DOC_EXT = Set.of("pdf", "doc", "docx", "ppt", "pptx", "zip");
    private static final Set<String> ALLOWED_VIDEO_EXT = Set.of("mp4", "mov", "webm", "m4v");
    private static final Set<String> ALLOWED_AUDIO_EXT = Set.of("mp3", "m4a", "wav", "aac");

    private final AssignmentRepository assignmentRepository;
    private final AssignmentCriterionRepository criterionRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final SubmissionCriterionScoreRepository criterionScoreRepository;
    private final AppointmentRepository appointmentRepository;
    private final AppointmentCompletionRepository appointmentCompletionRepository;
    private final UserRepository userRepository;
    private final UserBlockRepository userBlockRepository;
    private final NotificationService notificationService;
    private final CloudinaryService cloudinaryService;
    private final BaremTemplateProvider baremTemplateProvider;
    private final ObjectMapper objectMapper;

    @Value("${assignment.post-completion-assign-window-days:14}")
    private int postCompletionAssignWindowDays = 14;

    void setPostCompletionAssignWindowDays(int days) {
        this.postCompletionAssignWindowDays = days;
    }

    // ─── Templates ────────────────────────────────────────────────────────────

    public List<BaremTemplateResponse> getTemplates(String categoryName, String skillTitle) {
        List<BaremTemplateResponse> all = new ArrayList<>(baremTemplateProvider.getAllTemplates());
        if ((categoryName != null && !categoryName.isBlank()) || (skillTitle != null && !skillTitle.isBlank())) {
            BaremTemplateResponse suggested = baremTemplateProvider.suggestTemplate(categoryName, skillTitle);
            all.removeIf(t -> t.getCategoryKey().equals(suggested.getCategoryKey()));
            all.add(0, suggested);
        }
        return all;
    }

    // ─── Create / Update / Delete Assignment (Mentor) ─────────────────────────

    @Transactional
    public AssignmentDetailResponse createAssignment(UUID appointmentId, CreateAssignmentRequest request) {
        User currentUser = getCurrentUser();
        Appointment appt = getAppointmentOrThrow(appointmentId);
        long existingCount = assignmentRepository.countByAppointment_IdAndDeletedFalse(appointmentId);

        AssignCheckResult assignCheck = evaluateAssignPermission(appt, currentUser, existingCount);
        if (!assignCheck.allowed()) {
            throw new AppException(assignCheck.errorCode(), assignCheck.reason());
        }

        validateDueAtFuture(request.getDueAt());
        List<AttachmentDto> attachments = sanitizeAttachments(request.getPromptAttachments());
        PreparedScoringConfig scoring = prepareScoringConfig(request);
        Integer maxAttempts = resolveMaxAttempts(request);

        Assignment assignment = Assignment.builder()
                .appointment(appt)
                .mentor(appt.getProvider())
                .learner(appt.getReceiver())
                .orderIndex((int) existingCount + 1)
                .title(request.getTitle().trim())
                .description(request.getDescription().trim())
                .assignmentType(request.getAssignmentType() != null ? request.getAssignmentType() : AssignmentType.PRACTICE)
                .required(request.getRequired() == null || request.getRequired())
                .gradingMode(scoring.mode())
                .maxScore(scoring.maxScore())
                .passingScore(scoring.passingScore())
                .maxAttempts(maxAttempts)
                .attemptCount(0)
                .dueAt(request.getDueAt())
                .allowLateSubmission(request.getAllowLateSubmission() == null || request.getAllowLateSubmission())
                .promptAttachmentsJson(writeAttachmentsJson(attachments))
                .status(AssignmentStatus.ASSIGNED)
                .deleted(false)
                .build();

        Assignment saved = assignmentRepository.save(assignment);
        List<AssignmentCriterion> savedCriteria = saveCriteriaForAssignment(saved, scoring.criteriaRequests());

        notificationService.createNotification(
                appt.getReceiver(),
                currentUser,
                NotificationType.ASSIGNMENT_ASSIGNED,
                "Bạn có bài tập mới",
                currentUser.getFullName() + " vừa giao bài tập \"" + saved.getTitle() + "\" cho buổi học " + appt.getTitle() + ".",
                saved.getId()
        );

        return buildDetailResponse(saved, savedCriteria, List.of(), currentUser, false);
    }

    @Transactional
    public AssignmentDetailResponse updateAssignment(UUID assignmentId, CreateAssignmentRequest request) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        Appointment appt = assignment.getAppointment();

        requireMentor(assignment, currentUser);
        ensureAppointmentNotClosedAndNotBlocked(appt);

        if (assignment.getAttemptCount() > 0 || assignment.getStatus() != AssignmentStatus.ASSIGNED) {
            throw new AppException(ErrorCode.ASSIGNMENT_ALREADY_HAS_SUBMISSIONS);
        }

        validateDueAtFuture(request.getDueAt());
        List<AttachmentDto> attachments = sanitizeAttachments(request.getPromptAttachments());
        PreparedScoringConfig scoring = prepareScoringConfig(request);
        Integer maxAttempts = resolveMaxAttempts(request);

        assignment.setTitle(request.getTitle().trim());
        assignment.setDescription(request.getDescription().trim());
        assignment.setAssignmentType(request.getAssignmentType() != null ? request.getAssignmentType() : AssignmentType.PRACTICE);
        assignment.setRequired(request.getRequired() == null || request.getRequired());
        assignment.setGradingMode(scoring.mode());
        assignment.setMaxScore(scoring.maxScore());
        assignment.setPassingScore(scoring.passingScore());
        assignment.setMaxAttempts(maxAttempts);
        if (!Objects.equals(assignment.getDueAt(), request.getDueAt())) {
            assignment.setReminder24hSentAt(null);
            assignment.setReminder2hSentAt(null);
            assignment.setOverdueNotifiedAt(null);
        }
        assignment.setDueAt(request.getDueAt());
        assignment.setAllowLateSubmission(request.getAllowLateSubmission() == null || request.getAllowLateSubmission());
        assignment.setPromptAttachmentsJson(writeAttachmentsJson(attachments));

        Assignment saved = assignmentRepository.save(assignment);
        criterionRepository.deleteAllByAssignment_Id(saved.getId());
        List<AssignmentCriterion> savedCriteria = saveCriteriaForAssignment(saved, scoring.criteriaRequests());

        return buildDetailResponse(saved, savedCriteria, List.of(), currentUser, false);
    }

    @Transactional
    public void deleteAssignment(UUID assignmentId) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        requireMentor(assignment, currentUser);

        if (assignment.getAttemptCount() > 0 || assignment.getStatus() != AssignmentStatus.ASSIGNED) {
            throw new AppException(ErrorCode.ASSIGNMENT_ALREADY_HAS_SUBMISSIONS);
        }

        assignment.setDeleted(true);
        assignmentRepository.save(assignment);
    }

    @Transactional
    public AssignmentDetailResponse updateDeadline(UUID assignmentId, UpdateDeadlineRequest request) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        Appointment appt = assignment.getAppointment();

        requireMentor(assignment, currentUser);
        ensureAppointmentNotClosedAndNotBlocked(appt);

        if (assignment.getStatus() == AssignmentStatus.PASSED || assignment.getStatus() == AssignmentStatus.SUBMITTED) {
            throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE,
                    "Chỉ có thể gia hạn khi bài tập chưa nộp hoặc đang yêu cầu làm lại");
        }

        validateDueAtFuture(request.getDueAt());
        if (!Objects.equals(assignment.getDueAt(), request.getDueAt())) {
            assignment.setReminder24hSentAt(null);
            assignment.setReminder2hSentAt(null);
            assignment.setOverdueNotifiedAt(null);
        }
        assignment.setDueAt(request.getDueAt());
        if (request.getAllowLateSubmission() != null) {
            assignment.setAllowLateSubmission(request.getAllowLateSubmission());
        }

        Assignment saved = assignmentRepository.save(assignment);
        notificationService.createNotification(
                assignment.getLearner(),
                currentUser,
                NotificationType.ASSIGNMENT_DEADLINE_EXTENDED,
                "Hạn nộp bài tập đã được cập nhật",
                currentUser.getFullName() + " vừa cập nhật hạn nộp cho bài tập \"" + saved.getTitle() + "\".",
                saved.getId()
        );

        return loadDetailForUser(saved, currentUser);
    }

    @Transactional
    public AssignmentDetailResponse grantExtraAttempt(UUID assignmentId) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        Appointment appt = assignment.getAppointment();

        requireMentor(assignment, currentUser);
        ensureAppointmentNotClosedAndNotBlocked(appt);

        if (assignment.getStatus() != AssignmentStatus.FAILED || assignment.getMaxAttempts() == null) {
            throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE,
                    "Chỉ có thể cấp thêm lượt khi bài tập đã hết lượt nộp");
        }
        if (assignment.getMaxAttempts() >= MAX_ATTEMPTS_ABSOLUTE_CAP) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Đã đạt giới hạn tối đa " + MAX_ATTEMPTS_ABSOLUTE_CAP + " lượt nộp");
        }

        assignment.setMaxAttempts(assignment.getMaxAttempts() + 1);
        assignment.setStatus(AssignmentStatus.NEEDS_REVISION);
        Assignment saved = assignmentRepository.save(assignment);

        notificationService.createNotification(
                assignment.getLearner(),
                currentUser,
                NotificationType.ASSIGNMENT_DEADLINE_EXTENDED,
                "Bạn được cấp thêm 1 lượt nộp bài",
                currentUser.getFullName() + " đã mở thêm 1 lượt nộp cho bài tập \"" + saved.getTitle() + "\".",
                saved.getId()
        );

        return loadDetailForUser(saved, currentUser);
    }

    // ─── Submit Assignment (Learner) ──────────────────────────────────────────

    @Transactional
    public AssignmentDetailResponse submitAssignment(UUID assignmentId, SubmitAssignmentRequest request) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        Appointment appt = assignment.getAppointment();

        if (!assignment.getLearner().getId().equals(currentUser.getId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED, "Chỉ học viên của buổi học mới được nộp bài tập này");
        }
        ensureAppointmentNotClosedAndNotBlocked(appt);

        if (assignment.getStatus() != AssignmentStatus.ASSIGNED
                && assignment.getStatus() != AssignmentStatus.NEEDS_REVISION) {
            throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE,
                    "Bài tập hiện không ở trạng thái cho phép nộp");
        }

        if (assignment.getMaxAttempts() != null && assignment.getAttemptCount() >= assignment.getMaxAttempts()) {
            throw new AppException(ErrorCode.ASSIGNMENT_MAX_ATTEMPTS_REACHED);
        }

        Instant now = Instant.now();
        boolean isLate = assignment.getDueAt() != null && now.isAfter(assignment.getDueAt());
        if (isLate && !assignment.isAllowLateSubmission()) {
            throw new AppException(ErrorCode.ASSIGNMENT_OVERDUE);
        }

        String content = trimToNull(request.getContent());
        String link = validateSubmissionLink(request.getSubmissionLink());
        List<AttachmentDto> attachments = sanitizeAttachments(request.getAttachments());

        if (content == null && link == null && attachments.isEmpty()) {
            throw new AppException(ErrorCode.ASSIGNMENT_SUBMISSION_EMPTY);
        }

        int nextAttempt = assignment.getAttemptCount() + 1;
        AssignmentSubmission submission = AssignmentSubmission.builder()
                .assignment(assignment)
                .attemptNo(nextAttempt)
                .content(content)
                .submissionLink(link)
                .attachmentsJson(writeAttachmentsJson(attachments))
                .submittedAt(now)
                .late(isLate)
                .build();
        submissionRepository.save(submission);

        assignment.setAttemptCount(nextAttempt);
        assignment.setStatus(AssignmentStatus.SUBMITTED);
        assignment.setLatestSubmittedAt(now);
        Assignment saved = assignmentRepository.save(assignment);

        String lateTag = isLate ? " (Nộp trễ)" : "";
        notificationService.createNotification(
                assignment.getMentor(),
                currentUser,
                NotificationType.ASSIGNMENT_SUBMITTED,
                "Học viên đã nộp bài tập" + lateTag,
                currentUser.getFullName() + " vừa nộp bài \"" + saved.getTitle() + "\" (Lần " + nextAttempt + ")" + lateTag + ".",
                saved.getId()
        );

        return loadDetailForUser(saved, currentUser);
    }

    // ─── Grade & 24h Re-grade Submission (Mentor) ─────────────────────────────

    @Transactional
    public AssignmentDetailResponse gradeSubmission(UUID assignmentId, UUID submissionId, GradeSubmissionRequest request) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        Appointment appt = assignment.getAppointment();

        requireMentor(assignment, currentUser);
        ensureAppointmentNotClosedAndNotBlocked(appt);

        AssignmentSubmission submission = submissionRepository.findByIdAndAssignment_Id(submissionId, assignmentId)
                .orElseThrow(() -> new AppException(ErrorCode.SUBMISSION_NOT_FOUND));

        if (!Objects.equals(submission.getAttemptNo(), assignment.getAttemptCount())) {
            throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE,
                    "Chỉ có thể chấm hoặc sửa điểm cho lần nộp mới nhất");
        }

        Instant now = Instant.now();
        boolean isRegrade = submission.getGradedAt() != null;
        if (!isRegrade) {
            if (assignment.getStatus() != AssignmentStatus.SUBMITTED) {
                throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE,
                        "Học viên chưa nộp bài mới để chấm điểm");
            }
        } else {
            if (assignment.getStatus() == AssignmentStatus.ASSIGNED || assignment.getStatus() == AssignmentStatus.SUBMITTED) {
                throw new AppException(ErrorCode.ASSIGNMENT_INVALID_STATE);
            }
            if (now.isAfter(submission.getGradedAt().plus(REGRADE_WINDOW))) {
                throw new AppException(ErrorCode.ASSIGNMENT_REGRADE_EXPIRED);
            }
        }

        BigDecimal rawScore;
        List<SubmissionCriterionScore> newCriterionScores = new ArrayList<>();

        if (assignment.getGradingMode() == GradingMode.CRITERIA_SUM) {
            List<AssignmentCriterion> criteria = criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(assignmentId);
            if (criteria.isEmpty()) {
                throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID);
            }
            List<CriterionScoreRequest> inputScores = request.getCriterionScores();
            if (inputScores == null || inputScores.size() != criteria.size()) {
                throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID,
                        "Vui lòng chấm đủ tất cả " + criteria.size() + " mục điểm của bài tập");
            }

            Map<UUID, AssignmentCriterion> criterionMap = criteria.stream()
                    .collect(Collectors.toMap(AssignmentCriterion::getId, Function.identity()));
            Set<UUID> seen = new HashSet<>();
            BigDecimal sum = ZERO;

            for (CriterionScoreRequest cs : inputScores) {
                if (cs.getCriterionId() == null || !criterionMap.containsKey(cs.getCriterionId()) || !seen.add(cs.getCriterionId())) {
                    throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID,
                            "Danh sách mục điểm không khớp hoặc bị trùng lặp");
                }
                AssignmentCriterion crit = criterionMap.get(cs.getCriterionId());
                BigDecimal score = validateScoreValue(cs.getScore(), ZERO, crit.getMaxScore());
                sum = sum.add(score);
                newCriterionScores.add(SubmissionCriterionScore.builder()
                        .submission(submission)
                        .criterion(crit)
                        .criterionNameSnapshot(crit.getName())
                        .criterionMaxScoreSnapshot(crit.getMaxScore())
                        .score(score)
                        .comment(trimToNull(cs.getComment()))
                        .build());
            }
            rawScore = sum.setScale(2, RoundingMode.HALF_UP);
        } else {
            if (request.getRawScore() == null) {
                throw new AppException(ErrorCode.ASSIGNMENT_SCORE_INVALID, "Vui lòng nhập điểm cho bài nộp");
            }
            rawScore = validateScoreValue(request.getRawScore(), ZERO, assignment.getMaxScore());
        }

        BigDecimal normalizedScore = normalizeToTen(rawScore, assignment.getMaxScore());
        boolean passed = normalizedScore.compareTo(assignment.getPassingScore()) >= 0;

        String strengths = trimToNull(request.getStrengths());
        String improvements = trimToNull(request.getImprovements());
        String feedback = trimToNull(request.getMentorFeedback());

        if (!passed && feedback == null && improvements == null) {
            throw new AppException(ErrorCode.ASSIGNMENT_FEEDBACK_REQUIRED);
        }

        AssignmentStatus resultStatus;
        if (passed) {
            resultStatus = AssignmentStatus.PASSED;
        } else if (assignment.getMaxAttempts() != null && assignment.getAttemptCount() >= assignment.getMaxAttempts()) {
            resultStatus = AssignmentStatus.FAILED;
        } else {
            resultStatus = AssignmentStatus.NEEDS_REVISION;
        }

        String gradeLabel = resolveGradeLabel(normalizedScore, assignment.getPassingScore(), resultStatus == AssignmentStatus.FAILED);

        submission.setRawScore(rawScore);
        submission.setScore(normalizedScore);
        submission.setGradeLabel(gradeLabel);
        submission.setResultStatus(resultStatus);
        submission.setStrengths(strengths);
        submission.setImprovements(improvements);
        submission.setMentorFeedback(feedback);
        // Giữ nguyên mốc gradedAt ban đầu khi sửa điểm để không reset cửa sổ 24 giờ vô hạn
        if (!isRegrade) {
            submission.setGradedAt(now);
        }
        submissionRepository.save(submission);

        if (assignment.getGradingMode() == GradingMode.CRITERIA_SUM) {
            if (isRegrade) {
                criterionScoreRepository.deleteAllBySubmission_Id(submission.getId());
            }
            criterionScoreRepository.saveAll(newCriterionScores);
        }

        assignment.setStatus(resultStatus);
        assignment.setLatestRawScore(rawScore);
        assignment.setLatestScore(normalizedScore);
        assignment.setLatestGradeLabel(gradeLabel);
        assignment.setLatestGradedAt(now);
        Assignment saved = assignmentRepository.save(assignment);

        String notifTitle = isRegrade ? "Điểm bài tập đã được cập nhật" : "Bài tập đã được chấm điểm";
        String scoreDisplay = formatScore(normalizedScore) + "/10 (" + gradeLabel + ")";
        String notifBody = currentUser.getFullName()
                + (isRegrade ? " đã cập nhật điểm bài \"" : " đã chấm bài \"")
                + saved.getTitle() + "\": " + scoreDisplay + ".";

        notificationService.createNotification(
                assignment.getLearner(),
                currentUser,
                NotificationType.ASSIGNMENT_GRADED,
                notifTitle,
                notifBody,
                saved.getId()
        );

        return loadDetailForUser(saved, currentUser);
    }

    // ─── Queries ──────────────────────────────────────────────────────────────

    public AppointmentAssignmentsSummaryResponse getByAppointment(UUID appointmentId) {
        User currentUser = getCurrentUser();
        Appointment appt = getAppointmentOrThrow(appointmentId);
        requireParticipant(appt, currentUser);

        boolean viewerIsMentor = appt.getProvider().getId().equals(currentUser.getId());
        List<Assignment> assignments = assignmentRepository
                .findAllByAppointment_IdAndDeletedFalseOrderByOrderIndexAscCreatedAtAsc(appointmentId);

        int requiredTotal = 0;
        int requiredPassed = 0;
        int gradedRequiredCount = 0;
        int pendingGradeCount = 0;
        BigDecimal requiredScoreSum = ZERO;

        for (Assignment a : assignments) {
            if (a.getStatus() == AssignmentStatus.SUBMITTED) {
                pendingGradeCount++;
            }
            if (a.isRequired()) {
                requiredTotal++;
                if (a.getStatus() == AssignmentStatus.PASSED) {
                    requiredPassed++;
                }
                if (a.getLatestScore() != null) {
                    gradedRequiredCount++;
                    requiredScoreSum = requiredScoreSum.add(a.getLatestScore());
                }
            }
        }

        BigDecimal avgScore = gradedRequiredCount > 0
                ? requiredScoreSum.divide(BigDecimal.valueOf(gradedRequiredCount), 2, RoundingMode.HALF_UP)
                : null;
        String avgLabel = avgScore != null
                ? resolveGradeLabel(avgScore, DEFAULT_PASSING_SCORE, avgScore.compareTo(DEFAULT_PASSING_SCORE) < 0)
                : null;

        AssignCheckResult assignCheck = evaluateAssignPermission(appt, currentUser, assignments.size());

        return AppointmentAssignmentsSummaryResponse.builder()
                .appointmentId(appointmentId)
                .totalCount(assignments.size())
                .requiredTotal(requiredTotal)
                .requiredPassed(requiredPassed)
                .gradedRequiredCount(gradedRequiredCount)
                .pendingGradeCount(pendingGradeCount)
                .averageScore(avgScore)
                .averageGradeLabel(avgLabel)
                .viewerIsMentor(viewerIsMentor)
                .canAssignNew(assignCheck.allowed())
                .cannotAssignReason(assignCheck.reason())
                .assignWindowEndsAt(assignCheck.windowEndsAt())
                .assignments(assignments.stream().map(this::toSummaryResponse).toList())
                .build();
    }

    public AssignmentDetailResponse getAssignmentDetail(UUID assignmentId) {
        User currentUser = getCurrentUser();
        Assignment assignment = getActiveAssignmentOrThrow(assignmentId);
        requireParticipant(assignment.getAppointment(), currentUser);
        return loadDetailForUser(assignment, currentUser);
    }

    public List<AssignmentResponse> getMyAssignments(String role, String tab) {
        User currentUser = getCurrentUser();
        boolean asMentor = "MENTOR".equalsIgnoreCase(role);
        List<Assignment> raw = asMentor
                ? assignmentRepository.findAllByMentor_IdAndDeletedFalseOrderByCreatedAtDesc(currentUser.getId())
                : assignmentRepository.findAllByLearner_IdAndDeletedFalseOrderByCreatedAtDesc(currentUser.getId());

        Set<AssignmentStatus> filterStatuses = resolveTabStatuses(asMentor, tab);
        return raw.stream()
                .filter(a -> filterStatuses == null || filterStatuses.contains(a.getStatus()))
                .map(this::toSummaryResponse)
                .toList();
    }

    public AssignmentDashboardSummaryResponse getDashboardSummary() {
        User currentUser = getCurrentUser();
        UUID userId = currentUser.getId();

        long learnerTodo = assignmentRepository.countByLearner_IdAndStatusInAndDeletedFalse(
                userId, List.of(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION));
        long learnerWaiting = assignmentRepository.countByLearner_IdAndStatusInAndDeletedFalse(
                userId, List.of(AssignmentStatus.SUBMITTED));
        long mentorToGrade = assignmentRepository.countByMentor_IdAndStatusInAndDeletedFalse(
                userId, List.of(AssignmentStatus.SUBMITTED));
        long mentorActive = assignmentRepository.countByMentor_IdAndStatusInAndDeletedFalse(
                userId, List.of(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION));

        return AssignmentDashboardSummaryResponse.builder()
                .learnerTodoCount(learnerTodo)
                .learnerWaitingCount(learnerWaiting)
                .mentorToGradeCount(mentorToGrade)
                .mentorActiveCount(mentorActive)
                .totalActionNeeded(learnerTodo + mentorToGrade)
                .build();
    }

    // ─── Attachment Upload (Mentor & Learner) ─────────────────────────────────

    @Transactional
    public AttachmentDto uploadAttachment(UUID appointmentId, MultipartFile file) {
        User currentUser = getCurrentUser();
        Appointment appt = getAppointmentOrThrow(appointmentId);
        requireParticipant(appt, currentUser);
        ensureAppointmentNotClosedAndNotBlocked(appt);

        ValidatedUpload validated = validateUploadedFile(file);
        try {
            Map<String, Object> uploaded = cloudinaryService.uploadMediaFile(
                    file, "assignment_attachments", validated.cloudinaryResourceType());
            String url = (String) uploaded.get("secure_url");
            String publicId = (String) uploaded.get("public_id");
            String originalName = file.getOriginalFilename() != null && !file.getOriginalFilename().isBlank()
                    ? file.getOriginalFilename()
                    : switch (validated.fileType()) {
                        case "IMAGE" -> "attachment.jpg";
                        case "VIDEO" -> "video.mp4";
                        case "AUDIO" -> "audio.mp3";
                        default -> "document.pdf";
                    };

            return AttachmentDto.builder()
                    .url(url)
                    .publicId(publicId)
                    .name(originalName)
                    .fileType(validated.fileType())
                    .fileSize(file.getSize())
                    .build();
        } catch (IOException e) {
            log.error("Lỗi upload file bài tập lên Cloudinary: {}", e.getMessage());
            throw new AppException(ErrorCode.UPLOAD_FAILED);
        }
    }

    // ─── Scoring & Rule Helpers (package-private for direct unit testing) ────

    static BigDecimal normalizeToTen(BigDecimal rawScore, BigDecimal maxScore) {
        if (rawScore == null || maxScore == null || maxScore.compareTo(BigDecimal.ZERO) <= 0) {
            throw new AppException(ErrorCode.ASSIGNMENT_SCORE_INVALID);
        }
        BigDecimal normalized = rawScore.multiply(TEN).divide(maxScore, 2, RoundingMode.HALF_UP);
        if (normalized.compareTo(ZERO) < 0) return ZERO;
        if (normalized.compareTo(TEN) > 0) return TEN;
        return normalized;
    }

    static String resolveGradeLabel(BigDecimal normalizedScore, BigDecimal passingScore, boolean isFailedNoAttempts) {
        if (normalizedScore.compareTo(passingScore) < 0) {
            return isFailedNoAttempts ? "Chưa đạt" : "Cần làm lại";
        }
        if (normalizedScore.compareTo(new BigDecimal("9.00")) >= 0) return "Xuất sắc";
        if (normalizedScore.compareTo(new BigDecimal("8.00")) >= 0) return "Giỏi";
        if (normalizedScore.compareTo(new BigDecimal("6.50")) >= 0) return "Khá";
        return "Đạt";
    }

    static BigDecimal validateScoreValue(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null) {
            throw new AppException(ErrorCode.ASSIGNMENT_SCORE_INVALID);
        }
        if (value.stripTrailingZeros().scale() > 2) {
            throw new AppException(ErrorCode.ASSIGNMENT_SCORE_INVALID,
                    "Điểm số chỉ chấp nhận tối đa 2 chữ số thập phân");
        }
        if (value.compareTo(min) < 0 || value.compareTo(max) > 0) {
            throw new AppException(ErrorCode.ASSIGNMENT_SCORE_INVALID,
                    "Điểm số phải nằm trong khoảng " + formatScore(min) + " đến " + formatScore(max));
        }
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    // ─── Internal Helpers ─────────────────────────────────────────────────────

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }

    private Appointment getAppointmentOrThrow(UUID appointmentId) {
        return appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    private Assignment getActiveAssignmentOrThrow(UUID assignmentId) {
        return assignmentRepository.findByIdAndDeletedFalse(assignmentId)
                .orElseThrow(() -> new AppException(ErrorCode.ASSIGNMENT_NOT_FOUND));
    }

    private void requireParticipant(Appointment appt, User user) {
        boolean isMentor = appt.getProvider().getId().equals(user.getId());
        boolean isLearner = appt.getReceiver().getId().equals(user.getId());
        if (!isMentor && !isLearner) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
    }

    private void requireMentor(Assignment assignment, User user) {
        if (!assignment.getMentor().getId().equals(user.getId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED, "Chỉ người hướng dẫn của buổi học mới có quyền thao tác này");
        }
    }

    private void ensureAppointmentNotClosedAndNotBlocked(Appointment appt) {
        if (CLOSED_APPOINTMENT_STATUSES.contains(appt.getStatus())) {
            throw new AppException(ErrorCode.ASSIGNMENT_APPOINTMENT_INVALID_STATUS,
                    "Buổi hẹn đã bị hủy hoặc đang có tranh chấp, không thể thao tác bài tập");
        }
        if (isBlockedBetween(appt)) {
            throw new AppException(ErrorCode.USER_BLOCKED,
                    "Không thể thao tác bài tập vì hai tài khoản đang chặn nhau");
        }
    }

    private boolean isBlockedBetween(Appointment appt) {
        return userBlockRepository.existsBlockBetween(appt.getProvider().getId(), appt.getReceiver().getId());
    }

    private record AssignCheckResult(boolean allowed, ErrorCode errorCode, String reason, Instant windowEndsAt) {
        static AssignCheckResult ok(Instant windowEndsAt) {
            return new AssignCheckResult(true, null, null, windowEndsAt);
        }

        static AssignCheckResult deny(ErrorCode code, String reason, Instant windowEndsAt) {
            return new AssignCheckResult(false, code, reason, windowEndsAt);
        }
    }

    private AssignCheckResult evaluateAssignPermission(Appointment appt, User currentUser, long existingCount) {
        if (!appt.getProvider().getId().equals(currentUser.getId())) {
            return AssignCheckResult.deny(ErrorCode.ACCESS_DENIED, "Chỉ người hướng dẫn mới có thể giao bài tập", null);
        }
        if (isBlockedBetween(appt)) {
            return AssignCheckResult.deny(ErrorCode.USER_BLOCKED, "Không thể giao bài tập vì hai tài khoản đang chặn nhau", null);
        }
        User learner = appt.getReceiver();
        if (learner != null && (learner.isLocked() || learner.isDeleted())) {
            return AssignCheckResult.deny(ErrorCode.ACCOUNT_DELETED, "Tài khoản học viên hiện không còn hoạt động", null);
        }
        if (!ASSIGNABLE_APPOINTMENT_STATUSES.contains(appt.getStatus())) {
            return AssignCheckResult.deny(
                    ErrorCode.ASSIGNMENT_APPOINTMENT_INVALID_STATUS,
                    "Chỉ có thể giao bài khi lịch hẹn đã xác nhận, đang diễn ra hoặc đã hoàn thành",
                    null);
        }

        Instant windowEndsAt = null;
        if (appt.getStatus() == AppointmentStatus.COMPLETED && postCompletionAssignWindowDays > 0) {
            Instant completedAt = resolveAppointmentCompletedAt(appt);
            if (completedAt != null) {
                windowEndsAt = completedAt.plus(Duration.ofDays(postCompletionAssignWindowDays));
                if (Instant.now().isAfter(windowEndsAt)) {
                    return AssignCheckResult.deny(
                            ErrorCode.ASSIGNMENT_WINDOW_EXPIRED,
                            "Đã quá thời hạn " + postCompletionAssignWindowDays + " ngày sau khi kết thúc buổi học — không thể giao thêm bài mới",
                            windowEndsAt);
                }
            }
        }

        if (existingCount >= MAX_ASSIGNMENTS_PER_APPOINTMENT) {
            return AssignCheckResult.deny(
                    ErrorCode.ASSIGNMENT_LIMIT_EXCEEDED,
                    "Đã đạt giới hạn tối đa " + MAX_ASSIGNMENTS_PER_APPOINTMENT + " bài tập cho buổi học này",
                    windowEndsAt);
        }

        return AssignCheckResult.ok(windowEndsAt);
    }

    private Instant resolveAppointmentCompletedAt(Appointment appt) {
        List<AppointmentCompletion> completions = appointmentCompletionRepository
                .findByAppointmentIdOrderByConfirmedAtAsc(appt.getId());
        if (completions != null && !completions.isEmpty()) {
            AppointmentCompletion last = completions.get(completions.size() - 1);
            if (last.getConfirmedAt() != null) {
                return last.getConfirmedAt().atZone(ZoneId.systemDefault()).toInstant();
            }
        }
        if (appt.getUpdatedAt() != null) {
            return appt.getUpdatedAt();
        }
        return appt.getCreatedAt();
    }

    private record PreparedScoringConfig(GradingMode mode, BigDecimal maxScore, BigDecimal passingScore,
                                         List<CriterionRequest> criteriaRequests) {
    }

    private PreparedScoringConfig prepareScoringConfig(CreateAssignmentRequest request) {
        GradingMode mode = request.getGradingMode() != null ? request.getGradingMode() : GradingMode.TOTAL_SCORE;
        BigDecimal passingScore = request.getPassingScore() != null
                ? validateScoreValue(request.getPassingScore(), MIN_MAX_SCORE, TEN)
                : DEFAULT_PASSING_SCORE;

        if (mode == GradingMode.CRITERIA_SUM) {
            List<CriterionRequest> criteria = request.getCriteria();
            if (criteria == null || criteria.size() < MIN_CRITERIA_COUNT || criteria.size() > MAX_CRITERIA_COUNT) {
                throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID,
                        "Chế độ chia barem cần từ " + MIN_CRITERIA_COUNT + " đến " + MAX_CRITERIA_COUNT + " mục điểm");
            }
            BigDecimal sumMax = ZERO;
            for (CriterionRequest c : criteria) {
                if (c.getName() == null || c.getName().isBlank()) {
                    throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID, "Tên mục điểm không được để trống");
                }
                BigDecimal m = validateScoreValue(c.getMaxScore(), MIN_CRITERION_MAX_SCORE, MAX_ALLOWED_SCORE);
                sumMax = sumMax.add(m);
            }
            if (sumMax.compareTo(MIN_MAX_SCORE) < 0 || sumMax.compareTo(MAX_ALLOWED_SCORE) > 0) {
                throw new AppException(ErrorCode.ASSIGNMENT_CRITERIA_INVALID,
                        "Tổng điểm barem phải nằm trong khoảng 1 đến 1000");
            }
            return new PreparedScoringConfig(mode, sumMax.setScale(2, RoundingMode.HALF_UP), passingScore, criteria);
        }

        BigDecimal maxScore = request.getMaxScore() != null
                ? validateScoreValue(request.getMaxScore(), MIN_MAX_SCORE, MAX_ALLOWED_SCORE)
                : DEFAULT_MAX_SCORE;
        return new PreparedScoringConfig(GradingMode.TOTAL_SCORE, maxScore, passingScore, List.of());
    }

    private Integer resolveMaxAttempts(CreateAssignmentRequest request) {
        if (Boolean.TRUE.equals(request.getUnlimitedAttempts())) {
            return null;
        }
        return request.getMaxAttempts() != null ? request.getMaxAttempts() : 3;
    }

    private List<AssignmentCriterion> saveCriteriaForAssignment(Assignment assignment, List<CriterionRequest> requests) {
        if (requests == null || requests.isEmpty()) {
            return List.of();
        }
        List<AssignmentCriterion> entities = new ArrayList<>();
        for (int i = 0; i < requests.size(); i++) {
            CriterionRequest req = requests.get(i);
            entities.add(AssignmentCriterion.builder()
                    .assignment(assignment)
                    .orderIndex(i + 1)
                    .name(req.getName().trim())
                    .description(trimToNull(req.getDescription()))
                    .maxScore(req.getMaxScore().setScale(2, RoundingMode.HALF_UP))
                    .build());
        }
        return criterionRepository.saveAll(entities);
    }

    private void validateDueAtFuture(Instant dueAt) {
        if (dueAt != null && !dueAt.isAfter(Instant.now())) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Hạn nộp bài phải nằm ở thời điểm trong tương lai");
        }
    }

    private String validateSubmissionLink(String rawLink) {
        String link = trimToNull(rawLink);
        if (link == null) return null;
        String lower = link.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Đường link phải bắt đầu bằng http:// hoặc https://");
        }
        return link;
    }

    private List<AttachmentDto> sanitizeAttachments(List<AttachmentDto> raw) {
        if (raw == null || raw.isEmpty()) return List.of();
        if (raw.size() > MAX_ATTACHMENTS) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Chỉ được đính kèm tối đa " + MAX_ATTACHMENTS + " tệp");
        }
        List<AttachmentDto> result = new ArrayList<>();
        for (AttachmentDto dto : raw) {
            if (dto == null || dto.getUrl() == null || dto.getUrl().isBlank()) continue;
            String url = dto.getUrl().trim();
            String lower = url.toLowerCase(Locale.ROOT);
            if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
                throw new AppException(ErrorCode.INVALID_REQUEST, "Đường dẫn tệp đính kèm không hợp lệ");
            }
            result.add(AttachmentDto.builder()
                    .url(url)
                    .publicId(trimToNull(dto.getPublicId()))
                    .name(dto.getName() != null && !dto.getName().isBlank() ? dto.getName().trim() : "Tệp đính kèm")
                    .fileType(dto.getFileType() != null && !dto.getFileType().isBlank() ? dto.getFileType().trim() : "DOCUMENT")
                    .fileSize(dto.getFileSize())
                    .build());
        }
        return result;
    }

    record ValidatedUpload(String fileType, String cloudinaryResourceType) {}

    ValidatedUpload validateUploadedFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Tệp tải lên không được để trống");
        }
        String rawContentType = file.getContentType() != null ? file.getContentType() : "";
        String contentType = rawContentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        String ext = extractExtension(file.getOriginalFilename());
        boolean genericMime = "application/octet-stream".equals(contentType) || contentType.isBlank();

        boolean isImage = ALLOWED_IMAGE_MIME.contains(contentType) || (genericMime && ALLOWED_IMAGE_EXT.contains(ext));
        boolean isDoc = ALLOWED_DOC_MIME.contains(contentType) || (genericMime && ALLOWED_DOC_EXT.contains(ext));
        boolean isVideo = ALLOWED_VIDEO_MIME.contains(contentType) || (genericMime && ALLOWED_VIDEO_EXT.contains(ext));
        boolean isAudio = ALLOWED_AUDIO_MIME.contains(contentType)
                || (genericMime && ALLOWED_AUDIO_EXT.contains(ext))
                || ("video/mp4".equals(contentType) && "m4a".equals(ext));

        if (!isImage && !isDoc && !isVideo && !isAudio) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Định dạng tệp không hỗ trợ. Chấp nhận ảnh (JPG, PNG, WEBP, GIF), tài liệu (PDF, DOC, DOCX, PPT, PPTX, ZIP), video (MP4, MOV, WEBM) và âm thanh (MP3, M4A, WAV, AAC)");
        }

        if (isAudio) {
            if (file.getSize() > MAX_MEDIA_FILE_SIZE) {
                throw new AppException(ErrorCode.INVALID_REQUEST, "Dung lượng tệp âm thanh tối đa là 50MB");
            }
            return new ValidatedUpload("AUDIO", "video");
        }
        if (isVideo) {
            if (file.getSize() > MAX_MEDIA_FILE_SIZE) {
                throw new AppException(ErrorCode.INVALID_REQUEST, "Dung lượng tệp video tối đa là 50MB (video dài hơn vui lòng gửi qua link YouTube/Google Drive)");
            }
            return new ValidatedUpload("VIDEO", "video");
        }
        if (file.getSize() > MAX_IMAGE_DOC_FILE_SIZE) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Dung lượng ảnh hoặc tài liệu tối đa là 10MB");
        }
        return isImage ? new ValidatedUpload("IMAGE", "image") : new ValidatedUpload("DOCUMENT", "raw");
    }

    private static String extractExtension(String filename) {
        if (filename == null) return "";
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return "";
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private String writeAttachmentsJson(List<AttachmentDto> attachments) {
        if (attachments == null || attachments.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(attachments);
        } catch (Exception e) {
            log.warn("Không thể tuần tự hóa attachments JSON: {}", e.getMessage());
            return null;
        }
    }

    private List<AttachmentDto> readAttachmentsJson(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<AttachmentDto>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private Set<AssignmentStatus> resolveTabStatuses(boolean asMentor, String tab) {
        if (tab == null || tab.isBlank() || "ALL".equalsIgnoreCase(tab)) {
            return null;
        }
        String normalized = tab.trim().toUpperCase(Locale.ROOT);
        if (asMentor) {
            if ("TO_GRADE".equals(normalized)) return Set.of(AssignmentStatus.SUBMITTED);
            if ("ACTIVE".equals(normalized)) return Set.of(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION);
            if ("DONE".equals(normalized)) return Set.of(AssignmentStatus.PASSED, AssignmentStatus.FAILED);
        } else {
            if ("TODO".equals(normalized)) return Set.of(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION);
            if ("WAITING".equals(normalized)) return Set.of(AssignmentStatus.SUBMITTED);
            if ("DONE".equals(normalized)) return Set.of(AssignmentStatus.PASSED, AssignmentStatus.FAILED);
        }
        try {
            return Set.of(AssignmentStatus.valueOf(normalized));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private AssignmentDetailResponse loadDetailForUser(Assignment assignment, User currentUser) {
        List<AssignmentCriterion> criteria = assignment.getGradingMode() == GradingMode.CRITERIA_SUM
                ? criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(assignment.getId())
                : List.of();
        List<AssignmentSubmission> submissions = submissionRepository
                .findAllByAssignment_IdOrderByAttemptNoDesc(assignment.getId());
        boolean blocked = isBlockedBetween(assignment.getAppointment());
        return buildDetailResponse(assignment, criteria, submissions, currentUser, blocked);
    }

    private AssignmentDetailResponse buildDetailResponse(
            Assignment assignment,
            List<AssignmentCriterion> criteria,
            List<AssignmentSubmission> submissions,
            User currentUser,
            boolean blocked) {

        Appointment appt = assignment.getAppointment();
        boolean viewerIsMentor = assignment.getMentor().getId().equals(currentUser.getId());
        boolean appointmentClosed = CLOSED_APPOINTMENT_STATUSES.contains(appt.getStatus());
        Instant now = Instant.now();

        Map<UUID, List<SubmissionCriterionScore>> scoresBySubId = Map.of();
        if (!submissions.isEmpty() && assignment.getGradingMode() == GradingMode.CRITERIA_SUM) {
            List<UUID> subIds = submissions.stream().map(AssignmentSubmission::getId).filter(Objects::nonNull).toList();
            if (!subIds.isEmpty()) {
                Map<UUID, Integer> criterionOrder = criteria.stream()
                        .filter(c -> c.getId() != null)
                        .collect(Collectors.toMap(
                                AssignmentCriterion::getId,
                                AssignmentCriterion::getOrderIndex,
                                (first, second) -> first));
                Comparator<SubmissionCriterionScore> byCriterionOrder = Comparator.comparingInt(
                        s -> s.getCriterion() != null && s.getCriterion().getId() != null
                                ? criterionOrder.getOrDefault(s.getCriterion().getId(), Integer.MAX_VALUE)
                                : Integer.MAX_VALUE);
                scoresBySubId = criterionScoreRepository.findAllBySubmission_IdInOrderByCreatedAtAsc(subIds)
                        .stream()
                        .collect(Collectors.groupingBy(
                                s -> s.getSubmission().getId(),
                                Collectors.collectingAndThen(Collectors.toList(), list -> {
                                    list.sort(byCriterionOrder);
                                    return list;
                                })));
            }
        }

        AssignmentSubmission latestSub = submissions.isEmpty() ? null : submissions.get(0);

        boolean canEdit = viewerIsMentor && !appointmentClosed && !blocked
                && assignment.getAttemptCount() == 0 && assignment.getStatus() == AssignmentStatus.ASSIGNED;
        boolean canDelete = canEdit;

        boolean canSubmit = false;
        String cannotSubmitReason = null;
        if (!viewerIsMentor) {
            if (appointmentClosed) {
                cannotSubmitReason = "Buổi hẹn đã bị hủy hoặc đang có tranh chấp";
            } else if (blocked) {
                cannotSubmitReason = "Không thể nộp bài do hai tài khoản đang chặn nhau";
            } else if (assignment.getStatus() == AssignmentStatus.PASSED) {
                cannotSubmitReason = "Bài tập đã đạt và được khóa";
            } else if (assignment.getStatus() == AssignmentStatus.SUBMITTED) {
                cannotSubmitReason = "Bài nộp của bạn đang chờ người hướng dẫn chấm điểm";
            } else if (assignment.getStatus() == AssignmentStatus.FAILED
                    || (assignment.getMaxAttempts() != null && assignment.getAttemptCount() >= assignment.getMaxAttempts())) {
                cannotSubmitReason = "Bạn đã sử dụng hết số lượt nộp bài cho phép";
            } else if (assignment.getDueAt() != null && now.isAfter(assignment.getDueAt()) && !assignment.isAllowLateSubmission()) {
                cannotSubmitReason = "Bài tập đã quá hạn nộp và không cho phép nộp trễ";
            } else {
                canSubmit = true;
            }
        }

        boolean canGrade = viewerIsMentor && !appointmentClosed && !blocked
                && assignment.getStatus() == AssignmentStatus.SUBMITTED
                && latestSub != null && latestSub.getGradedAt() == null;

        Instant regradeUntil = (latestSub != null && latestSub.getGradedAt() != null)
                ? latestSub.getGradedAt().plus(REGRADE_WINDOW)
                : null;
        boolean canRegrade = viewerIsMentor && !appointmentClosed && !blocked
                && latestSub != null && latestSub.getGradedAt() != null
                && Objects.equals(latestSub.getAttemptNo(), assignment.getAttemptCount())
                && assignment.getStatus() != AssignmentStatus.SUBMITTED
                && assignment.getStatus() != AssignmentStatus.ASSIGNED
                && regradeUntil != null && !now.isAfter(regradeUntil);

        boolean canExtendDeadline = viewerIsMentor && !appointmentClosed && !blocked
                && (assignment.getStatus() == AssignmentStatus.ASSIGNED
                || assignment.getStatus() == AssignmentStatus.NEEDS_REVISION
                || assignment.getStatus() == AssignmentStatus.FAILED);

        boolean canGrantAttempt = viewerIsMentor && !appointmentClosed && !blocked
                && assignment.getStatus() == AssignmentStatus.FAILED
                && assignment.getMaxAttempts() != null
                && assignment.getMaxAttempts() < MAX_ATTEMPTS_ABSOLUTE_CAP;

        Map<UUID, List<SubmissionCriterionScore>> finalScoresBySubId = scoresBySubId;
        List<SubmissionResponse> submissionResponses = submissions.stream()
                .map(s -> toSubmissionResponse(s, finalScoresBySubId.getOrDefault(s.getId(), List.of())))
                .toList();

        return AssignmentDetailResponse.builder()
                .assignment(toSummaryResponse(assignment))
                .criteria(criteria.stream().map(this::toCriterionResponse).toList())
                .submissions(submissionResponses)
                .viewerIsMentor(viewerIsMentor)
                .canEdit(canEdit)
                .canDelete(canDelete)
                .canSubmit(canSubmit)
                .cannotSubmitReason(cannotSubmitReason)
                .canGrade(canGrade)
                .canRegrade(canRegrade)
                .regradeUntil(canRegrade ? regradeUntil : null)
                .canExtendDeadline(canExtendDeadline)
                .canGrantAttempt(canGrantAttempt)
                .build();
    }

    private AssignmentResponse toSummaryResponse(Assignment a) {
        Appointment appt = a.getAppointment();
        String skillName = (appt.getSkill() != null && appt.getSkill().getName() != null)
                ? appt.getSkill().getName()
                : appt.getTitle();
        String categoryName = (appt.getSkill() != null && appt.getSkill().getCategory() != null)
                ? appt.getSkill().getCategory().getName()
                : null;
        boolean overdue = a.getDueAt() != null
                && Instant.now().isAfter(a.getDueAt())
                && (a.getStatus() == AssignmentStatus.ASSIGNED || a.getStatus() == AssignmentStatus.NEEDS_REVISION);

        return AssignmentResponse.builder()
                .id(a.getId())
                .appointmentId(appt.getId())
                .appointmentTitle(appt.getTitle())
                .skillName(skillName)
                .categoryName(categoryName)
                .appointmentStatus(appt.getStatus() != null ? appt.getStatus().name() : null)
                .mentorId(a.getMentor().getId())
                .mentorName(a.getMentor().getFullName())
                .mentorAvatarUrl(a.getMentor().getAvatarUrl())
                .learnerId(a.getLearner().getId())
                .learnerName(a.getLearner().getFullName())
                .learnerAvatarUrl(a.getLearner().getAvatarUrl())
                .orderIndex(a.getOrderIndex())
                .title(a.getTitle())
                .description(a.getDescription())
                .assignmentType(a.getAssignmentType())
                .required(a.isRequired())
                .gradingMode(a.getGradingMode())
                .maxScore(a.getMaxScore())
                .passingScore(a.getPassingScore())
                .maxAttempts(a.getMaxAttempts())
                .attemptCount(a.getAttemptCount())
                .dueAt(a.getDueAt())
                .allowLateSubmission(a.isAllowLateSubmission())
                .overdue(overdue)
                .promptAttachments(readAttachmentsJson(a.getPromptAttachmentsJson()))
                .status(a.getStatus())
                .latestRawScore(a.getLatestRawScore())
                .latestScore(a.getLatestScore())
                .latestGradeLabel(a.getLatestGradeLabel())
                .latestSubmittedAt(a.getLatestSubmittedAt())
                .latestGradedAt(a.getLatestGradedAt())
                .createdAt(a.getCreatedAt())
                .build();
    }

    private CriterionResponse toCriterionResponse(AssignmentCriterion c) {
        return CriterionResponse.builder()
                .id(c.getId())
                .orderIndex(c.getOrderIndex())
                .name(c.getName())
                .description(c.getDescription())
                .maxScore(c.getMaxScore())
                .build();
    }

    private SubmissionResponse toSubmissionResponse(AssignmentSubmission s, List<SubmissionCriterionScore> scores) {
        return SubmissionResponse.builder()
                .id(s.getId())
                .attemptNo(s.getAttemptNo())
                .content(s.getContent())
                .submissionLink(s.getSubmissionLink())
                .attachments(readAttachmentsJson(s.getAttachmentsJson()))
                .submittedAt(s.getSubmittedAt())
                .late(s.isLate())
                .rawScore(s.getRawScore())
                .score(s.getScore())
                .gradeLabel(s.getGradeLabel())
                .resultStatus(s.getResultStatus())
                .strengths(s.getStrengths())
                .improvements(s.getImprovements())
                .mentorFeedback(s.getMentorFeedback())
                .gradedAt(s.getGradedAt())
                .criterionScores(scores.stream().map(cs -> CriterionScoreResponse.builder()
                        .id(cs.getId())
                        .criterionId(cs.getCriterion() != null ? cs.getCriterion().getId() : null)
                        .criterionName(cs.getCriterionNameSnapshot())
                        .criterionMaxScore(cs.getCriterionMaxScoreSnapshot())
                        .score(cs.getScore())
                        .comment(cs.getComment())
                        .build()).toList())
                .build();
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String formatScore(BigDecimal score) {
        if (score == null) return "0";
        BigDecimal stripped = score.stripTrailingZeros();
        return stripped.scale() < 0 ? stripped.setScale(0, RoundingMode.UNNECESSARY).toPlainString() : stripped.toPlainString();
    }
}
