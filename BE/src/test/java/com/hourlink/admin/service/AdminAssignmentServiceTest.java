package com.hourlink.admin.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse;
import com.hourlink.admin.dto.response.AdminAssignmentOverviewResponse;
import com.hourlink.admin.dto.response.AdminAssignmentResponse;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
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
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.entity.SkillCategory;
import com.hourlink.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminAssignmentServiceTest {

    @Mock
    private AssignmentRepository assignmentRepository;
    @Mock
    private AssignmentCriterionRepository criterionRepository;
    @Mock
    private AssignmentSubmissionRepository submissionRepository;
    @Mock
    private SubmissionCriterionScoreRepository criterionScoreRepository;

    private AdminAssignmentService service;
    private Instant now;
    private User mentor;
    private User learner;
    private Appointment apptN3;
    private Appointment apptNoSkill;

    @BeforeEach
    void setUp() {
        service = new AdminAssignmentService(
                assignmentRepository,
                criterionRepository,
                submissionRepository,
                criterionScoreRepository,
                new ObjectMapper()
        );
        now = Instant.parse("2026-12-20T07:00:00Z");

        mentor = new User();
        mentor.setId(UUID.randomUUID());
        mentor.setFullName("Nguyễn Mentor");
        mentor.setEmail("mentor@hourlink.vn");

        learner = new User();
        learner.setId(UUID.randomUUID());
        learner.setFullName("Trần Học Viên");
        learner.setEmail("learner@hourlink.vn");

        SkillCategory cat = new SkillCategory();
        cat.setName("Ngôn ngữ");
        Skill skill = new Skill();
        skill.setName("Tiếng Nhật N3");
        skill.setCategory(cat);

        apptN3 = new Appointment();
        apptN3.setId(UUID.randomUUID());
        apptN3.setTitle("Hỗ trợ: Dạy N3");
        apptN3.setStatus(AppointmentStatus.CONFIRMED);
        apptN3.setSkill(skill);

        apptNoSkill = new Appointment();
        apptNoSkill.setId(UUID.randomUUID());
        apptNoSkill.setTitle("Buổi luyện Spring Boot");
        apptNoSkill.setStatus(AppointmentStatus.COMPLETED);
        apptNoSkill.setSkill(null);
    }

    private Assignment buildAssignment(
            Appointment appt,
            String title,
            AssignmentStatus status,
            boolean required,
            BigDecimal latestScore,
            String gradeLabel,
            Instant dueAt,
            Instant submittedAt,
            Instant gradedAt,
            boolean deleted
    ) {
        Assignment a = Assignment.builder()
                .appointment(appt)
                .mentor(mentor)
                .learner(learner)
                .title(title)
                .description("Mô tả chi tiết bài tập")
                .assignmentType(AssignmentType.PRACTICE)
                .required(required)
                .gradingMode(GradingMode.TOTAL_SCORE)
                .maxScore(new BigDecimal("10.00"))
                .passingScore(new BigDecimal("5.00"))
                .attemptCount(1)
                .maxAttempts(3)
                .status(status)
                .latestRawScore(latestScore)
                .latestScore(latestScore)
                .latestGradeLabel(gradeLabel)
                .dueAt(dueAt)
                .latestSubmittedAt(submittedAt)
                .latestGradedAt(gradedAt)
                .allowLateSubmission(true)
                .deleted(deleted)
                .build();
        a.setId(UUID.randomUUID());
        a.setCreatedAt(now.minus(14, ChronoUnit.DAYS));
        return a;
    }

    @Test
    void emptyOverviewReturnsSafeNullRatesAndFiveZeroBuckets() {
        AdminAssignmentOverviewResponse res = service.computeOverview(List.of(), List.of(), now);

        assertEquals(0, res.totalAssignments());
        assertEquals(0, res.gradedCount());
        assertEquals(0, res.pendingGradeOver7DaysCount());
        assertNull(res.averageScore());
        assertNull(res.passRatePercent());
        assertNull(res.failOrRevisionRatePercent());
        assertNull(res.overdueRatePercent());
        assertNull(res.onTimeRatePercent());
        assertNull(res.avgGradingHours());
        assertEquals(5, res.gradeDistribution().size());
        assertTrue(res.gradeDistribution().stream().allMatch(b -> b.count() == 0 && b.percent() == 0.0));
        assertTrue(res.pendingOver7Days().isEmpty());
    }

    @Test
    void overviewComputesMetricsDistributionAndOldestPendingAlerts() {
        Assignment passed = buildAssignment(
                apptN3, "Bài nghe hiểu 1", AssignmentStatus.PASSED, true,
                new BigDecimal("9.00"), "Xuất sắc",
                now.minus(3, ChronoUnit.DAYS),
                now.minus(5, ChronoUnit.DAYS),
                now.minus(4, ChronoUnit.DAYS),
                false
        );
        Assignment needsRev = buildAssignment(
                apptNoSkill, "REST API CRUD", AssignmentStatus.NEEDS_REVISION, true,
                new BigDecimal("4.00"), "Cần làm lại",
                now.minus(1, ChronoUnit.DAYS),
                now.minus(3, ChronoUnit.DAYS),
                now.minus(2, ChronoUnit.DAYS),
                false
        );
        Assignment failed = buildAssignment(
                apptN3, "Bài kiểm tra tổng hợp", AssignmentStatus.FAILED, false,
                new BigDecimal("3.50"), "Chưa đạt",
                now.minus(10, ChronoUnit.DAYS),
                now.minus(11, ChronoUnit.DAYS),
                now.minus(10, ChronoUnit.DAYS),
                false
        );
        Assignment waiting10Days = buildAssignment(
                apptN3, "Bài nộp 10 ngày trước", AssignmentStatus.SUBMITTED, true,
                null, null, null,
                now.minus(10, ChronoUnit.DAYS), null,
                false
        );
        Assignment waiting8Days = buildAssignment(
                apptNoSkill, "Bài nộp 8 ngày trước", AssignmentStatus.SUBMITTED, true,
                null, null, null,
                now.minus(8, ChronoUnit.DAYS), null,
                false
        );
        Assignment overdueAssigned = buildAssignment(
                apptN3, "Bài chưa nộp quá hạn", AssignmentStatus.ASSIGNED, true,
                null, null,
                now.minus(2, ChronoUnit.DAYS), null, null,
                false
        );
        Assignment deleted = buildAssignment(
                apptN3, "Đã xóa mềm", AssignmentStatus.PASSED, true,
                new BigDecimal("10.00"), "Xuất sắc",
                null, null, now,
                true
        );

        AssignmentSubmission s1 = AssignmentSubmission.builder()
                .assignment(passed).attemptNo(1)
                .submittedAt(now.minus(24, ChronoUnit.HOURS))
                .gradedAt(now.minus(18, ChronoUnit.HOURS))
                .late(false).build();
        AssignmentSubmission s2 = AssignmentSubmission.builder()
                .assignment(needsRev).attemptNo(1)
                .submittedAt(now.minus(14, ChronoUnit.HOURS))
                .gradedAt(now.minus(2, ChronoUnit.HOURS))
                .late(true).build();
        AssignmentSubmission s3 = AssignmentSubmission.builder()
                .assignment(failed).attemptNo(1)
                .submittedAt(now.minus(4, ChronoUnit.HOURS))
                .gradedAt(now.minus(2, ChronoUnit.HOURS))
                .late(false).build();

        AdminAssignmentOverviewResponse res = service.computeOverview(
                List.of(passed, needsRev, failed, waiting10Days, waiting8Days, overdueAssigned, deleted),
                List.of(s1, s2, s3),
                now
        );

        assertEquals(6, res.totalAssignments());
        assertEquals(5, res.requiredAssignments());
        assertEquals(3, res.gradedCount());
        assertEquals(1, res.passedCount());
        assertEquals(1, res.needsRevisionCount());
        assertEquals(1, res.failedCount());
        assertEquals(2, res.waitingGradeCount());
        assertEquals(1, res.notSubmittedCount());
        assertEquals(2, res.overdueCount()); // needsRev + overdueAssigned
        assertEquals(2, res.pendingGradeOver7DaysCount());

        // (9.00 + 4.00 + 3.50) / 3 = 5.50
        assertEquals(5.5, res.averageScore());
        assertEquals(33.3, res.passRatePercent());
        assertEquals(66.7, res.failOrRevisionRatePercent());
        assertEquals(33.3, res.overdueRatePercent());
        assertEquals(66.7, res.onTimeRatePercent());
        // (6 + 12 + 2) / 3 = 6.7 giờ
        assertEquals(6.7, res.avgGradingHours());

        // Pending alerts sắp xếp chờ lâu nhất trước
        assertEquals(2, res.pendingOver7Days().size());
        assertEquals(waiting10Days.getId(), res.pendingOver7Days().get(0).id());
        assertEquals(10, res.pendingOver7Days().get(0).waitingDays());
        assertEquals(waiting8Days.getId(), res.pendingOver7Days().get(1).id());
        assertEquals(8, res.pendingOver7Days().get(1).waitingDays());
        assertEquals("Buổi luyện Spring Boot", res.pendingOver7Days().get(1).skillName());

        // Distribution: 1 Xuất sắc, 2 Cần cải thiện
        assertEquals(1, res.gradeDistribution().get(0).count());
        assertEquals(33.3, res.gradeDistribution().get(0).percent());
        assertEquals(2, res.gradeDistribution().get(4).count());
        assertEquals(66.7, res.gradeDistribution().get(4).percent());
    }

    @Test
    void getOverviewSkipsSubmissionQueryWhenNoActiveAssignments() {
        when(assignmentRepository.findAllActiveWithDetails()).thenReturn(List.of());

        AdminAssignmentOverviewResponse res = service.getOverview();
        assertEquals(0, res.totalAssignments());
        verifyNoInteractions(submissionRepository);
    }

    @Test
    @SuppressWarnings("unchecked")
    void getAssignmentsUsesSpecificationAndMapsSummary() {
        Assignment a = buildAssignment(
                apptN3, "Luyện nói N3", AssignmentStatus.PASSED, true,
                new BigDecimal("8.50"), "Giỏi",
                now.plus(1, ChronoUnit.DAYS),
                now.minus(2, ChronoUnit.HOURS),
                now.minus(1, ChronoUnit.HOURS),
                false
        );
        Pageable pageable = PageRequest.of(0, 10);
        when(assignmentRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(a), pageable, 1));

        Page<AdminAssignmentResponse> page = service.getAssignments(
                "luyện nói", AssignmentStatus.PASSED, AssignmentType.PRACTICE, false, false, pageable
        );

        assertEquals(1, page.getTotalElements());
        AdminAssignmentResponse item = page.getContent().get(0);
        assertEquals("Luyện nói N3", item.title());
        assertEquals("Tiếng Nhật N3", item.skillName());
        assertEquals("Ngôn ngữ", item.categoryName());
        assertEquals("Nguyễn Mentor", item.mentorName());
        assertEquals("Trần Học Viên", item.learnerName());
        assertFalse(item.overdue());
    }

    @Test
    void getAssignmentDetailLoadsCriteriaSubmissionsScoresAndAttachments() {
        Assignment a = buildAssignment(
                apptN3, "Luyện đọc hiểu N3", AssignmentStatus.PASSED, true,
                new BigDecimal("8.50"), "Giỏi",
                null, now.minus(2, ChronoUnit.HOURS), now.minus(1, ChronoUnit.HOURS),
                false
        );
        a.setPromptAttachmentsJson("[{\"url\":\"https://cdn/prompt.pdf\",\"name\":\"de.pdf\",\"fileType\":\"DOCUMENT\"}]");

        AssignmentCriterion c1 = AssignmentCriterion.builder()
                .assignment(a).orderIndex(1).name("Từ vựng").maxScore(new BigDecimal("5.00")).build();
        c1.setId(UUID.randomUUID());

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(a).attemptNo(1).content("Bài làm của em")
                .attachmentsJson("[{\"url\":\"https://cdn/ans.pdf\",\"name\":\"bai.pdf\",\"fileType\":\"DOCUMENT\"}]")
                .submittedAt(now.minus(2, ChronoUnit.HOURS)).late(false)
                .rawScore(new BigDecimal("8.50")).score(new BigDecimal("8.50"))
                .gradeLabel("Giỏi").resultStatus(AssignmentStatus.PASSED)
                .mentorFeedback("Làm rất tốt").gradedAt(now.minus(1, ChronoUnit.HOURS))
                .build();
        sub.setId(UUID.randomUUID());

        SubmissionCriterionScore sc = SubmissionCriterionScore.builder()
                .submission(sub).criterion(c1).criterionNameSnapshot("Từ vựng")
                .criterionMaxScoreSnapshot(new BigDecimal("5.00")).score(new BigDecimal("4.50"))
                .comment("Nắm vững").build();
        sc.setId(UUID.randomUUID());

        when(assignmentRepository.findByIdAndDeletedFalse(a.getId())).thenReturn(Optional.of(a));
        when(criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(a.getId())).thenReturn(List.of(c1));
        when(submissionRepository.findAllByAssignment_IdOrderByAttemptNoDesc(a.getId())).thenReturn(List.of(sub));
        when(criterionScoreRepository.findAllBySubmission_IdInOrderByCreatedAtAsc(List.of(sub.getId())))
                .thenReturn(List.of(sc));

        AdminAssignmentDetailResponse detail = service.getAssignmentDetail(a.getId());

        assertEquals(a.getId(), detail.summary().id());
        assertEquals(1, detail.promptAttachments().size());
        assertEquals("de.pdf", detail.promptAttachments().get(0).getName());
        assertEquals(1, detail.criteria().size());
        assertEquals(1, detail.submissions().size());
        assertEquals(1, detail.submissions().get(0).attachments().size());
        assertEquals(1, detail.submissions().get(0).criterionScores().size());
        assertEquals("Từ vựng", detail.submissions().get(0).criterionScores().get(0).criterionName());
    }

    @Test
    void getAssignmentDetailThrowsWhenNotFound() {
        UUID id = UUID.randomUUID();
        when(assignmentRepository.findByIdAndDeletedFalse(id)).thenReturn(Optional.empty());

        AppException ex = assertThrows(AppException.class, () -> service.getAssignmentDetail(id));
        assertEquals(ErrorCode.ASSIGNMENT_NOT_FOUND, ex.getErrorCode());
    }
}
