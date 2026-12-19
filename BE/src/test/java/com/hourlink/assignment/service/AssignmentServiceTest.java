package com.hourlink.assignment.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.entity.AppointmentCompletion;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentCompletionRepository;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.dto.request.*;
import com.hourlink.assignment.dto.response.AppointmentAssignmentsSummaryResponse;
import com.hourlink.assignment.dto.response.AssignmentDetailResponse;
import com.hourlink.assignment.dto.response.BaremTemplateResponse;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentCriterion;
import com.hourlink.assignment.entity.AssignmentSubmission;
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
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    @Mock AssignmentRepository assignmentRepository;
    @Mock AssignmentCriterionRepository criterionRepository;
    @Mock AssignmentSubmissionRepository submissionRepository;
    @Mock SubmissionCriterionScoreRepository criterionScoreRepository;
    @Mock AppointmentRepository appointmentRepository;
    @Mock AppointmentCompletionRepository appointmentCompletionRepository;
    @Mock UserRepository userRepository;
    @Mock UserBlockRepository userBlockRepository;
    @Mock NotificationService notificationService;
    @Mock CloudinaryService cloudinaryService;

    private AssignmentService service;
    private User mentor;
    private User learner;
    private User stranger;
    private Appointment appointment;

    @BeforeEach
    void setUp() {
        service = new AssignmentService(
                assignmentRepository,
                criterionRepository,
                submissionRepository,
                criterionScoreRepository,
                appointmentRepository,
                appointmentCompletionRepository,
                userRepository,
                userBlockRepository,
                notificationService,
                cloudinaryService,
                new BaremTemplateProvider(),
                new ObjectMapper()
        );
        service.setPostCompletionAssignWindowDays(14);

        mentor = User.builder().email("mentor@hourlink.vn").fullName("Anh Minh").build();
        mentor.setId(UUID.randomUUID());

        learner = User.builder().email("learner@hourlink.vn").fullName("Bạn Lan").build();
        learner.setId(UUID.randomUUID());

        stranger = User.builder().email("stranger@hourlink.vn").fullName("Người Lạ").build();
        stranger.setId(UUID.randomUUID());

        appointment = Appointment.builder()
                .provider(mentor)
                .receiver(learner)
                .title("React Hooks cơ bản")
                .status(AppointmentStatus.CONFIRMED)
                .timeCreditAmount(2.0)
                .build();
        appointment.setId(UUID.randomUUID());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(User user) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getEmail(), null, List.of()));
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
    }

    // ─── 1. Multiple assignments & limit ─────────────────────────────────────

    @Test
    void createMultipleAssignments_incrementsOrderIndexAndRejectsAbove20() {
        authenticateAs(mentor);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(assignmentRepository.countByAppointment_IdAndDeletedFalse(appointment.getId())).thenReturn(2L);
        when(assignmentRepository.save(any(Assignment.class))).thenAnswer(inv -> {
            Assignment a = inv.getArgument(0);
            a.setId(UUID.randomUUID());
            return a;
        });

        AssignmentDetailResponse created = service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder()
                        .title("Bài tập 3: Custom Hooks")
                        .description("Viết useLocalStorage hook.")
                        .assignmentType(AssignmentType.PRACTICE)
                        .gradingMode(GradingMode.TOTAL_SCORE)
                        .build());

        assertEquals(3, created.getAssignment().getOrderIndex());
        assertEquals(new BigDecimal("10.00"), created.getAssignment().getMaxScore());
        assertEquals(new BigDecimal("5.00"), created.getAssignment().getPassingScore());
        assertEquals(AssignmentStatus.ASSIGNED, created.getAssignment().getStatus());
        verify(notificationService).createNotification(
                eq(learner), eq(mentor), eq(NotificationType.ASSIGNMENT_ASSIGNED),
                anyString(), anyString(), eq(created.getAssignment().getId()));

        // Vượt giới hạn 20 bài
        when(assignmentRepository.countByAppointment_IdAndDeletedFalse(appointment.getId())).thenReturn(20L);
        AppException ex = assertThrows(AppException.class, () -> service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder().title("Bài 21").description("Quá giới hạn").build()));
        assertEquals(ErrorCode.ASSIGNMENT_LIMIT_EXCEEDED, ex.getErrorCode());
    }

    // ─── 2. Appointment status, 14-day window & UserBlock guards ─────────────

    @Test
    void createAssignment_rejectsInvalidAppointmentStatusesAndBlockedUsers() {
        authenticateAs(mentor);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(assignmentRepository.countByAppointment_IdAndDeletedFalse(appointment.getId())).thenReturn(0L);

        // Chặn PENDING / CANCELLED / DISPUTED
        for (AppointmentStatus badStatus : List.of(
                AppointmentStatus.PENDING, AppointmentStatus.RESCHEDULED,
                AppointmentStatus.CANCELLED, AppointmentStatus.DISPUTED)) {
            appointment.setStatus(badStatus);
            when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
            AppException ex = assertThrows(AppException.class, () -> service.createAssignment(appointment.getId(),
                    CreateAssignmentRequest.builder().title("Test").description("Desc").build()));
            assertEquals(ErrorCode.ASSIGNMENT_APPOINTMENT_INVALID_STATUS, ex.getErrorCode());
        }

        // Chặn khi 2 bên chặn nhau
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(true);
        AppException blockedEx = assertThrows(AppException.class, () -> service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder().title("Test").description("Desc").build()));
        assertEquals(ErrorCode.USER_BLOCKED, blockedEx.getErrorCode());
    }

    @Test
    void createAssignment_postCompletion14DayWindow_allowsWithin14DaysAndRejectsAfter14Days() {
        authenticateAs(mentor);
        appointment.setStatus(AppointmentStatus.COMPLETED);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(assignmentRepository.countByAppointment_IdAndDeletedFalse(appointment.getId())).thenReturn(0L);

        // Quá 15 ngày -> từ chối
        AppointmentCompletion oldCompletion = AppointmentCompletion.builder()
                .appointment(appointment)
                .confirmedAt(LocalDateTime.now().minusDays(15))
                .build();
        when(appointmentCompletionRepository.findByAppointmentIdOrderByConfirmedAtAsc(appointment.getId()))
                .thenReturn(List.of(oldCompletion));

        AppException expiredEx = assertThrows(AppException.class, () -> service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder().title("Bài trễ").description("Quá 14 ngày").build()));
        assertEquals(ErrorCode.ASSIGNMENT_WINDOW_EXPIRED, expiredEx.getErrorCode());

        // Trong vòng 5 ngày -> cho phép
        AppointmentCompletion recentCompletion = AppointmentCompletion.builder()
                .appointment(appointment)
                .confirmedAt(LocalDateTime.now().minusDays(5))
                .build();
        when(appointmentCompletionRepository.findByAppointmentIdOrderByConfirmedAtAsc(appointment.getId()))
                .thenReturn(List.of(recentCompletion));
        when(assignmentRepository.save(any(Assignment.class))).thenAnswer(inv -> {
            Assignment a = inv.getArgument(0);
            a.setId(UUID.randomUUID());
            return a;
        });

        AssignmentDetailResponse res = service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder().title("Bài ôn tập").description("Trong hạn 14 ngày").build());
        assertNotNull(res.getAssignment().getId());
    }

    // ─── 3. Authorization / IDOR checks ──────────────────────────────────────

    @Test
    void authorization_blocksStrangerAndWrongRoles() {
        Assignment a = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));

        // Người lạ xem chi tiết -> 403
        authenticateAs(stranger);
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        AppException viewEx = assertThrows(AppException.class, () -> service.getAssignmentDetail(a.getId()));
        assertEquals(ErrorCode.ACCESS_DENIED, viewEx.getErrorCode());

        // Mentor tự nộp bài -> 403
        authenticateAs(mentor);
        AppException mentorSubEx = assertThrows(AppException.class, () -> service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder().content("Mentor nộp hộ").build()));
        assertEquals(ErrorCode.ACCESS_DENIED, mentorSubEx.getErrorCode());

        // Học viên tự giao bài -> 403
        authenticateAs(learner);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(assignmentRepository.countByAppointment_IdAndDeletedFalse(appointment.getId())).thenReturn(0L);
        AppException learnerAssignEx = assertThrows(AppException.class, () -> service.createAssignment(appointment.getId(),
                CreateAssignmentRequest.builder().title("Tự giao").description("Desc").build()));
        assertEquals(ErrorCode.ACCESS_DENIED, learnerAssignEx.getErrorCode());
    }

    // ─── 4. Exact BigDecimal scoring & custom scale normalization ────────────

    @Test
    void totalScoreMode_normalizesCustomScaleAccuratelyAndRejectsInvalidDecimals() {
        // Thang 40 câu -> 31/40 = 7.75/10 (Khá)
        Assignment a = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("40.00"), new BigDecimal("5.00"));
        a.setAttemptCount(1);
        a.setStatus(AssignmentStatus.SUBMITTED);

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(a).attemptNo(1).content("Bài làm 40 câu").submittedAt(Instant.now()).build();
        sub.setId(UUID.randomUUID());

        authenticateAs(mentor);
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(submissionRepository.findByIdAndAssignment_Id(sub.getId(), a.getId())).thenReturn(Optional.of(sub));
        when(submissionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(a.getId())).thenReturn(List.of(sub));

        // 3 chữ số thập phân -> bị từ chối
        AppException scaleEx = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder().rawScore(new BigDecimal("31.333")).build()));
        assertEquals(ErrorCode.ASSIGNMENT_SCORE_INVALID, scaleEx.getErrorCode());

        // Vượt maxScore (41 > 40) -> bị từ chối
        AppException rangeEx = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder().rawScore(new BigDecimal("41.00")).build()));
        assertEquals(ErrorCode.ASSIGNMENT_SCORE_INVALID, rangeEx.getErrorCode());

        // Chấm đúng 31 / 40 -> 7.75 / 10 (Khá)
        AssignmentDetailResponse graded = service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder()
                        .rawScore(new BigDecimal("31"))
                        .mentorFeedback("Làm chắc phần ngữ pháp")
                        .build());

        assertEquals(new BigDecimal("31.00"), graded.getAssignment().getLatestRawScore());
        assertEquals(new BigDecimal("7.75"), graded.getAssignment().getLatestScore());
        assertEquals("Khá", graded.getAssignment().getLatestGradeLabel());
        assertEquals(AssignmentStatus.PASSED, graded.getAssignment().getStatus());
        assertTrue(graded.isCanRegrade());
    }

    // ─── 5. Barem (CRITERIA_SUM) exact summing & validation ──────────────────

    @Test
    void criteriaSumMode_sumsExactBigDecimalAndValidatesAllCriteriaPresent() {
        Assignment a = buildSavedAssignment(GradingMode.CRITERIA_SUM, new BigDecimal("20.00"), new BigDecimal("5.00"));
        a.setAttemptCount(1);
        a.setStatus(AssignmentStatus.SUBMITTED);

        AssignmentCriterion c1 = AssignmentCriterion.builder().assignment(a).orderIndex(1).name("Phần 1").maxScore(new BigDecimal("10.00")).build();
        c1.setId(UUID.randomUUID());
        AssignmentCriterion c2 = AssignmentCriterion.builder().assignment(a).orderIndex(2).name("Phần 2").maxScore(new BigDecimal("10.00")).build();
        c2.setId(UUID.randomUUID());

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(a).attemptNo(1).content("Bài nộp barem").submittedAt(Instant.now()).build();
        sub.setId(UUID.randomUUID());

        authenticateAs(mentor);
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(submissionRepository.findByIdAndAssignment_Id(sub.getId(), a.getId())).thenReturn(Optional.of(sub));
        when(criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(a.getId())).thenReturn(List.of(c1, c2));

        // Thiếu tiêu chí c2 -> lỗi
        AppException missingEx = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder()
                        .criterionScores(List.of(CriterionScoreRequest.builder().criterionId(c1.getId()).score(new BigDecimal("8.50")).build()))
                        .build()));
        assertEquals(ErrorCode.ASSIGNMENT_CRITERIA_INVALID, missingEx.getErrorCode());

        // Điểm mục vượt maxScore -> lỗi
        AppException overEx = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder()
                        .criterionScores(List.of(
                                CriterionScoreRequest.builder().criterionId(c1.getId()).score(new BigDecimal("10.50")).build(),
                                CriterionScoreRequest.builder().criterionId(c2.getId()).score(new BigDecimal("8.00")).build()
                        )).build()));
        assertEquals(ErrorCode.ASSIGNMENT_SCORE_INVALID, overEx.getErrorCode());

        // Chấm đúng 8.25 + 8.75 = 17.00 / 20.00 -> 8.50 / 10 (Giỏi)
        when(submissionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(a.getId())).thenReturn(List.of(sub));
        when(criterionScoreRepository.findAllBySubmission_IdInOrderByCreatedAtAsc(anyCollection())).thenReturn(List.of());

        AssignmentDetailResponse res = service.gradeSubmission(a.getId(), sub.getId(),
                GradeSubmissionRequest.builder()
                        .criterionScores(List.of(
                                CriterionScoreRequest.builder().criterionId(c1.getId()).score(new BigDecimal("8.25")).comment("Ổn").build(),
                                CriterionScoreRequest.builder().criterionId(c2.getId()).score(new BigDecimal("8.75")).comment("Rất tốt").build()
                        ))
                        .mentorFeedback("Hoàn thành tốt!")
                        .build());

        assertEquals(new BigDecimal("17.00"), res.getAssignment().getLatestRawScore());
        assertEquals(new BigDecimal("8.50"), res.getAssignment().getLatestScore());
        assertEquals("Giỏi", res.getAssignment().getLatestGradeLabel());
        verify(criterionScoreRepository).saveAll(anyList());
    }

    // ─── 6. Submission rules: empty, link, late, edit/delete lock ────────────

    @Test
    void submitAssignment_enforcesLatePolicyAndContentRequirements() {
        Assignment a = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        a.setDueAt(Instant.now().minus(Duration.ofHours(2)));
        a.setAllowLateSubmission(false);

        authenticateAs(learner);
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);

        // Khóa nộp trễ -> ASSIGNMENT_OVERDUE
        AppException overdueEx = assertThrows(AppException.class, () -> service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder().content("Em nộp muộn").build()));
        assertEquals(ErrorCode.ASSIGNMENT_OVERDUE, overdueEx.getErrorCode());

        // Bật cho phép nộp trễ nhưng rỗng toàn bộ -> ASSIGNMENT_SUBMISSION_EMPTY
        a.setAllowLateSubmission(true);
        AppException emptyEx = assertThrows(AppException.class, () -> service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder().content("   ").build()));
        assertEquals(ErrorCode.ASSIGNMENT_SUBMISSION_EMPTY, emptyEx.getErrorCode());

        // Link không hợp lệ (không bắt đầu bằng http/https) -> INVALID_REQUEST
        AppException linkEx = assertThrows(AppException.class, () -> service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder().submissionLink("javascript:alert(1)").build()));
        assertEquals(ErrorCode.INVALID_REQUEST, linkEx.getErrorCode());

        // Nộp hợp lệ khi cho phép nộp trễ -> gắn isLate = true
        when(submissionRepository.save(any(AssignmentSubmission.class))).thenAnswer(inv -> {
            AssignmentSubmission s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(assignmentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(a.getId())).thenReturn(List.of());

        AssignmentDetailResponse submitted = service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder()
                        .content("Bài nộp muộn có link")
                        .submissionLink("https://github.com/lan/hooks")
                        .build());

        assertEquals(AssignmentStatus.SUBMITTED, submitted.getAssignment().getStatus());
        assertEquals(1, submitted.getAssignment().getAttemptCount());

        // Mentor cố sửa hoặc xóa bài đã có bài nộp -> ASSIGNMENT_ALREADY_HAS_SUBMISSIONS
        authenticateAs(mentor);
        AppException editEx = assertThrows(AppException.class, () -> service.updateAssignment(a.getId(),
                CreateAssignmentRequest.builder().title("Sửa đề").description("Đề mới").build()));
        assertEquals(ErrorCode.ASSIGNMENT_ALREADY_HAS_SUBMISSIONS, editEx.getErrorCode());

        AppException delEx = assertThrows(AppException.class, () -> service.deleteAssignment(a.getId()));
        assertEquals(ErrorCode.ASSIGNMENT_ALREADY_HAS_SUBMISSIONS, delEx.getErrorCode());
    }

    // ─── 7. Revision loop, feedback required, FAILED + grantAttempt, 24h regrade

    @Test
    void gradingLoop_requiresFeedbackWhenBelowPass_handlesFailedGrantAnd24hRegrade() {
        Assignment a = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        a.setMaxAttempts(1);
        a.setAttemptCount(1);
        a.setStatus(AssignmentStatus.SUBMITTED);

        AssignmentSubmission sub1 = AssignmentSubmission.builder()
                .assignment(a).attemptNo(1).content("Lần 1").submittedAt(Instant.now()).build();
        sub1.setId(UUID.randomUUID());

        authenticateAs(mentor);
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(submissionRepository.findByIdAndAssignment_Id(sub1.getId(), a.getId())).thenReturn(Optional.of(sub1));

        // Chấm < 5.0 mà thiếu nhận xét -> ASSIGNMENT_FEEDBACK_REQUIRED
        AppException fbEx = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub1.getId(),
                GradeSubmissionRequest.builder().rawScore(new BigDecimal("4.25")).build()));
        assertEquals(ErrorCode.ASSIGNMENT_FEEDBACK_REQUIRED, fbEx.getErrorCode());

        // Chấm 4.25 kèm góp ý, vì maxAttempts=1 nên chuyển sang FAILED
        when(submissionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(a.getId())).thenReturn(List.of(sub1));

        AssignmentDetailResponse failedRes = service.gradeSubmission(a.getId(), sub1.getId(),
                GradeSubmissionRequest.builder()
                        .rawScore(new BigDecimal("4.25"))
                        .improvements("Cần bổ sung phần giải thích")
                        .build());
        assertEquals(AssignmentStatus.FAILED, failedRes.getAssignment().getStatus());
        assertEquals("Chưa đạt", failedRes.getAssignment().getLatestGradeLabel());
        assertTrue(failedRes.isCanGrantAttempt());

        // Mentor sửa điểm trong vòng 24h (nhầm 4.25 -> 6.50) -> chuyển sang PASSED
        Instant originalGradedAt = sub1.getGradedAt();
        AssignmentDetailResponse regraded = service.gradeSubmission(a.getId(), sub1.getId(),
                GradeSubmissionRequest.builder()
                        .rawScore(new BigDecimal("6.50"))
                        .mentorFeedback("Chấm lại sau khi xem kỹ ảnh đính kèm")
                        .build());
        assertEquals(AssignmentStatus.PASSED, regraded.getAssignment().getStatus());
        assertEquals("Khá", regraded.getAssignment().getLatestGradeLabel());
        assertEquals(originalGradedAt, sub1.getGradedAt()); // Không reset đồng hồ 24h!

        // Sau 25 giờ -> từ chối sửa điểm
        sub1.setGradedAt(Instant.now().minus(Duration.ofHours(25)));
        AppException expiredRegrade = assertThrows(AppException.class, () -> service.gradeSubmission(a.getId(), sub1.getId(),
                GradeSubmissionRequest.builder().rawScore(new BigDecimal("7.00")).build()));
        assertEquals(ErrorCode.ASSIGNMENT_REGRADE_EXPIRED, expiredRegrade.getErrorCode());

        // Test grantExtraAttempt khi bài đang FAILED
        a.setStatus(AssignmentStatus.FAILED);
        AssignmentDetailResponse granted = service.grantExtraAttempt(a.getId());
        assertEquals(2, granted.getAssignment().getMaxAttempts());
        assertEquals(AssignmentStatus.NEEDS_REVISION, granted.getAssignment().getStatus());
    }

    // ─── 8. Appointment summary average excludes optional assignments ────────

    @Test
    void getByAppointment_averagesOnlyRequiredGradedAssignments() {
        Assignment req1 = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        req1.setRequired(true);
        req1.setStatus(AssignmentStatus.PASSED);
        req1.setLatestScore(new BigDecimal("8.00"));

        Assignment req2 = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        req2.setRequired(true);
        req2.setStatus(AssignmentStatus.PASSED);
        req2.setLatestScore(new BigDecimal("9.00"));

        Assignment optionalLow = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        optionalLow.setRequired(false);
        optionalLow.setStatus(AssignmentStatus.NEEDS_REVISION);
        optionalLow.setLatestScore(new BigDecimal("2.00"));

        authenticateAs(learner);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(assignmentRepository.findAllByAppointment_IdAndDeletedFalseOrderByOrderIndexAscCreatedAtAsc(appointment.getId()))
                .thenReturn(List.of(req1, req2, optionalLow));

        AppointmentAssignmentsSummaryResponse summary = service.getByAppointment(appointment.getId());
        assertEquals(3, summary.getTotalCount());
        assertEquals(2, summary.getRequiredTotal());
        assertEquals(2, summary.getRequiredPassed());
        assertEquals(new BigDecimal("8.50"), summary.getAverageScore()); // (8 + 9) / 2, không bị bài luyện thêm 2.0 kéo tụt
        assertEquals("Giỏi", summary.getAverageGradeLabel());
    }

    @Test
    void templates_returns8CategoriesWithBestMatchFirst() {
        List<BaremTemplateResponse> templates = service.getTemplates("Lập trình", "Spring Boot");
        assertEquals(8, templates.size());
        assertEquals("PROGRAMMING", templates.get(0).getCategoryKey());
        for (BaremTemplateResponse t : templates) {
            BigDecimal sum = t.getCriteria().stream()
                    .map(BaremTemplateResponse.TemplateCriterion::getMaxScore)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            assertEquals(0, new BigDecimal("10.00").compareTo(sum), "Template " + t.getCategoryKey() + " must sum to 10");
        }
    }

    // ─── 9. Attachment limits: 10 files, 10MB image/doc, 50MB video/audio ───

    @Test
    void attachmentValidation_enforcesPerTypeSizeLimitsAndSupportsVideoAudio() throws Exception {
        // Ảnh & tài liệu <= 10MB hợp lệ; > 10MB bị chặn (khớp Cloudinary Free)
        AssignmentService.ValidatedUpload imgOk = service.validateUploadedFile(
                sizedFile("photo.jpg", "image/jpeg", 10L * 1024 * 1024));
        assertEquals("IMAGE", imgOk.fileType());
        assertEquals("image", imgOk.cloudinaryResourceType());

        assertThrows(AppException.class, () -> service.validateUploadedFile(
                sizedFile("huge.pdf", "application/pdf", 10L * 1024 * 1024 + 1)));

        // Video (MP4, iOS QuickTime MOV) & Audio (MP3, M4A) <= 50MB hợp lệ -> resource_type = video
        AssignmentService.ValidatedUpload mp4Ok = service.validateUploadedFile(
                sizedFile("demo.mp4", "video/mp4", 48L * 1024 * 1024));
        assertEquals("VIDEO", mp4Ok.fileType());
        assertEquals("video", mp4Ok.cloudinaryResourceType());

        AssignmentService.ValidatedUpload movOk = service.validateUploadedFile(
                sizedFile("clip.mov", "video/quicktime", 50L * 1024 * 1024));
        assertEquals("VIDEO", movOk.fileType());
        assertEquals("video", movOk.cloudinaryResourceType());

        AssignmentService.ValidatedUpload audioOk = service.validateUploadedFile(
                sizedFile("speaking.m4a", "video/mp4", 20L * 1024 * 1024));
        assertEquals("AUDIO", audioOk.fileType());
        assertEquals("video", audioOk.cloudinaryResourceType());

        // Video > 50MB bị chặn; file thực thi .exe bị chặn
        assertThrows(AppException.class, () -> service.validateUploadedFile(
                sizedFile("too_big.mp4", "video/mp4", 50L * 1024 * 1024 + 1)));
        assertThrows(AppException.class, () -> service.validateUploadedFile(
                sizedFile("malware.exe", "application/octet-stream", 1024)));

        // End-to-end uploadAttachment gọi uploadMediaFile với resource_type "video"
        authenticateAs(learner);
        when(appointmentRepository.findById(appointment.getId())).thenReturn(Optional.of(appointment));
        when(userBlockRepository.existsBlockBetween(mentor.getId(), learner.getId())).thenReturn(false);
        when(cloudinaryService.uploadMediaFile(any(MultipartFile.class), eq("assignment_attachments"), eq("video")))
                .thenReturn(Map.of("secure_url", "https://res.cloudinary.com/demo/video/upload/pitch.mp4", "public_id", "pitch"));

        AttachmentDto uploaded = service.uploadAttachment(appointment.getId(),
                sizedFile("pitch.mp4", "video/mp4", 12L * 1024 * 1024));
        assertEquals("VIDEO", uploaded.getFileType());
        assertEquals("https://res.cloudinary.com/demo/video/upload/pitch.mp4", uploaded.getUrl());

        // Kiểm tra tối đa 10 tệp (11 tệp bị từ chối)
        Assignment a = buildSavedAssignment(GradingMode.TOTAL_SCORE, new BigDecimal("10.00"), new BigDecimal("5.00"));
        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        List<AttachmentDto> elevenFiles = new ArrayList<>();
        for (int i = 1; i <= 11; i++) {
            elevenFiles.add(AttachmentDto.builder()
                    .url("https://res.cloudinary.com/demo/image/upload/f" + i + ".jpg")
                    .name("f" + i + ".jpg")
                    .fileType("IMAGE")
                    .build());
        }
        assertThrows(AppException.class, () -> service.submitAssignment(a.getId(),
                SubmitAssignmentRequest.builder().attachments(elevenFiles).build()));
    }

    private MultipartFile sizedFile(String filename, String contentType, long fakeSizeBytes) {
        return new MockMultipartFile("file", filename, contentType, new byte[]{1, 2, 3}) {
            @Override
            public long getSize() {
                return fakeSizeBytes;
            }
        };
    }

    private Assignment buildSavedAssignment(GradingMode mode, BigDecimal maxScore, BigDecimal passingScore) {
        Assignment a = Assignment.builder()
                .appointment(appointment)
                .mentor(mentor)
                .learner(learner)
                .orderIndex(1)
                .title("Bài tập kiểm thử")
                .description("Nội dung kiểm thử")
                .assignmentType(AssignmentType.PRACTICE)
                .required(true)
                .gradingMode(mode)
                .maxScore(maxScore)
                .passingScore(passingScore)
                .maxAttempts(3)
                .attemptCount(0)
                .allowLateSubmission(true)
                .status(AssignmentStatus.ASSIGNED)
                .deleted(false)
                .build();
        a.setId(UUID.randomUUID());
        return a;
    }
}
