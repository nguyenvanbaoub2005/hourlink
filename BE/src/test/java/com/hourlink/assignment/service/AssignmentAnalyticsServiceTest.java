package com.hourlink.assignment.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.assignment.dto.response.AssignmentAnalyticsResponse;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentSubmission;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.skill.entity.SkillCategory;
import com.hourlink.skill.entity.Skill;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AssignmentAnalyticsServiceTest {

    @Mock
    private AssignmentRepository assignmentRepository;
    @Mock
    private AssignmentSubmissionRepository submissionRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private AssignmentAnalyticsService analyticsService;

    private User mentor;
    private User learner;
    private Appointment apptN3;
    private Appointment apptSpring;
    private Instant now;

    @BeforeEach
    void setUp() {
        now = Instant.parse("2026-12-20T07:00:00Z");

        mentor = new User();
        mentor.setId(UUID.randomUUID());
        mentor.setEmail("mentor@hourlink.vn");
        mentor.setFullName("Nguyễn Mentor");

        learner = new User();
        learner.setId(UUID.randomUUID());
        learner.setEmail("learner@hourlink.vn");
        learner.setFullName("Trần Học Viên");

        SkillCategory langCat = new SkillCategory();
        langCat.setName("Ngôn ngữ");
        Skill skillN3 = new Skill();
        skillN3.setName("Tiếng Nhật N3");
        skillN3.setCategory(langCat);

        apptN3 = new Appointment();
        apptN3.setId(UUID.randomUUID());
        apptN3.setTitle("Hỗ trợ: Dạy N3");
        apptN3.setSkill(skillN3);

        apptSpring = new Appointment();
        apptSpring.setId(UUID.randomUUID());
        apptSpring.setTitle("Học Spring Boot API");
        apptSpring.setSkill(null); // Test fallback sang appointment.title
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private Assignment buildAssignment(
            Appointment appt,
            String title,
            AssignmentStatus status,
            boolean required,
            BigDecimal score,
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
                .description("Mô tả bài tập")
                .required(required)
                .status(status)
                .latestScore(score)
                .latestGradeLabel(gradeLabel)
                .dueAt(dueAt)
                .latestSubmittedAt(submittedAt)
                .latestGradedAt(gradedAt)
                .deleted(deleted)
                .build();
        a.setId(UUID.randomUUID());
        a.setCreatedAt(now.minus(10, ChronoUnit.DAYS));
        return a;
    }

    @Test
    void emptyDataReturnsSafeNullMetricsAndZeroBuckets() {
        AssignmentAnalyticsResponse res = analyticsService.computeAnalytics("LEARNER", List.of(), List.of(), now);

        assertEquals("LEARNER", res.getRole());
        assertEquals(0, res.getTotalAssignments());
        assertEquals(0, res.getGradedCount());
        assertNull(res.getAverageScore());
        assertNull(res.getAverageGradeLabel());
        assertNull(res.getPassRatePercent());
        assertNull(res.getOnTimeRatePercent());
        assertNull(res.getBestScore());
        assertNull(res.getScoreDelta());
        assertNull(res.getAvgGradingHours());
        assertEquals(5, res.getGradeDistribution().size());
        assertTrue(res.getGradeDistribution().stream().allMatch(b -> b.getCount() == 0));
        assertTrue(res.getScoreTrend().isEmpty());
        assertTrue(res.getSkillBreakdown().isEmpty());
        assertTrue(res.getHighlights().isEmpty());
    }

    @Test
    void learnerAnalyticsComputesTrendsSkillsBucketsAndExcludesDeleted() {
        Assignment a1 = buildAssignment(
                apptN3, "Nghe hiểu bài 1", AssignmentStatus.PASSED, true,
                new BigDecimal("7.00"), "Khá",
                now.minus(5, ChronoUnit.DAYS),
                now.minus(6, ChronoUnit.DAYS),
                now.minus(5, ChronoUnit.DAYS),
                false
        );
        Assignment a2 = buildAssignment(
                apptN3, "Đọc hiểu bài 2", AssignmentStatus.PASSED, true,
                new BigDecimal("9.50"), "Xuất sắc",
                now.minus(2, ChronoUnit.DAYS),
                now.minus(3, ChronoUnit.DAYS),
                now.minus(2, ChronoUnit.DAYS),
                false
        );
        Assignment a3 = buildAssignment(
                apptSpring, "REST API CRUD", AssignmentStatus.NEEDS_REVISION, true,
                new BigDecimal("4.00"), "Cần làm lại",
                now.minus(1, ChronoUnit.DAYS), // quá hạn vì NEEDS_REVISION và dueAt < now
                now.minus(2, ChronoUnit.DAYS),
                now.minus(1, ChronoUnit.DAYS),
                false
        );
        Assignment a4 = buildAssignment(
                apptSpring, "Viết Unit Test", AssignmentStatus.ASSIGNED, false,
                null, null,
                now.plus(2, ChronoUnit.DAYS),
                null, null,
                false
        );
        Assignment deleted = buildAssignment(
                apptN3, "Bài đã xóa", AssignmentStatus.PASSED, true,
                new BigDecimal("10.00"), "Xuất sắc",
                null, null, now,
                true
        );

        AssignmentSubmission s1 = AssignmentSubmission.builder()
                .assignment(a1).attemptNo(1).submittedAt(now.minus(6, ChronoUnit.DAYS)).late(false).gradedAt(now.minus(5, ChronoUnit.DAYS)).build();
        AssignmentSubmission s2 = AssignmentSubmission.builder()
                .assignment(a2).attemptNo(1).submittedAt(now.minus(3, ChronoUnit.DAYS)).late(true).gradedAt(now.minus(2, ChronoUnit.DAYS)).build();
        AssignmentSubmission s3 = AssignmentSubmission.builder()
                .assignment(a3).attemptNo(1).submittedAt(now.minus(2, ChronoUnit.DAYS)).late(false).gradedAt(now.minus(1, ChronoUnit.DAYS)).build();

        AssignmentAnalyticsResponse res = analyticsService.computeAnalytics(
                "LEARNER", List.of(a1, a2, a3, a4, deleted), List.of(s1, s2, s3), now
        );

        assertEquals(4, res.getTotalAssignments());
        assertEquals(3, res.getRequiredAssignments());
        assertEquals(3, res.getGradedCount());
        assertEquals(2, res.getPassedCount());
        assertEquals(1, res.getNeedsRevisionCount());
        assertEquals(1, res.getNotSubmittedCount());
        assertEquals(1, res.getOverdueCount());

        // (7.00 + 9.50 + 4.00) / 3 = 6.83
        assertEquals(new BigDecimal("6.83"), res.getAverageScore());
        assertEquals("Khá", res.getAverageGradeLabel());
        assertEquals(new BigDecimal("66.7"), res.getPassRatePercent());
        assertEquals(new BigDecimal("66.7"), res.getOnTimeRatePercent());
        assertEquals(new BigDecimal("9.50"), res.getBestScore());
        assertEquals(new BigDecimal("4.00"), res.getLatestScore());
        // Chênh lệch: 4.00 (a3) - 9.50 (a2) = -5.50
        assertEquals(new BigDecimal("-5.50"), res.getScoreDelta());

        // Trend tăng dần theo thời gian chấm: a1 -> a2 -> a3
        assertEquals(List.of(a1.getId(), a2.getId(), a3.getId()),
                res.getScoreTrend().stream().map(AssignmentAnalyticsResponse.ScoreTrendPoint::getAssignmentId).toList());

        // Portfolio highlights chỉ gồm bài PASSED, sắp xếp điểm cao xuống thấp: a2 -> a1
        assertEquals(List.of(a2.getId(), a1.getId()),
                res.getHighlights().stream().map(AssignmentAnalyticsResponse.PortfolioHighlightItem::getAssignmentId).toList());
        assertEquals("Nguyễn Mentor", res.getHighlights().get(0).getPartnerName());

        // Skill breakdown: Tiếng Nhật N3 (2 bài chấm, TB 8.25) rồi Học Spring Boot API (1 bài chấm, TB 4.00)
        assertEquals(2, res.getSkillBreakdown().size());
        assertEquals("Tiếng Nhật N3", res.getSkillBreakdown().get(0).getSkillName());
        assertEquals("Ngôn ngữ", res.getSkillBreakdown().get(0).getCategoryName());
        assertEquals(new BigDecimal("8.25"), res.getSkillBreakdown().get(0).getAverageScore());
        assertEquals("Học Spring Boot API", res.getSkillBreakdown().get(1).getSkillName());
        assertNull(res.getSkillBreakdown().get(1).getCategoryName());
    }

    @Test
    void mentorAnalyticsCalculatesGradingTurnaroundAndOver7DayPendingAlert() {
        Assignment waitingOld = buildAssignment(
                apptN3, "Bài nộp lâu chưa chấm", AssignmentStatus.SUBMITTED, true,
                null, null, null,
                now.minus(9, ChronoUnit.DAYS), null,
                false
        );
        Assignment gradedFast = buildAssignment(
                apptN3, "Bài đã chấm", AssignmentStatus.PASSED, true,
                new BigDecimal("8.50"), "Giỏi", null,
                now.minus(1, ChronoUnit.DAYS),
                now.minus(18, ChronoUnit.HOURS),
                false
        );

        // Chấm sau 6h và sau 12h → trung bình 9.0 giờ
        AssignmentSubmission s1 = AssignmentSubmission.builder()
                .assignment(gradedFast).attemptNo(1)
                .submittedAt(now.minus(24, ChronoUnit.HOURS))
                .gradedAt(now.minus(18, ChronoUnit.HOURS))
                .late(false).build();
        AssignmentSubmission s2 = AssignmentSubmission.builder()
                .assignment(gradedFast).attemptNo(2)
                .submittedAt(now.minus(14, ChronoUnit.HOURS))
                .gradedAt(now.minus(2, ChronoUnit.HOURS))
                .late(false).build();

        AssignmentAnalyticsResponse res = analyticsService.computeAnalytics(
                "MENTOR", List.of(waitingOld, gradedFast), List.of(s1, s2), now
        );

        assertEquals("MENTOR", res.getRole());
        assertEquals(1, res.getWaitingGradeCount());
        assertEquals(1, res.getPendingGradeOver7DaysCount());
        assertEquals(new BigDecimal("9.0"), res.getAvgGradingHours());
        assertEquals("Trần Học Viên", res.getHighlights().get(0).getPartnerName());
    }

    @Test
    void getMyAnalyticsRoutesRoleAndSkipsSubmissionQueryWhenEmpty() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(learner.getEmail(), "n/a", List.of())
        );
        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));
        when(assignmentRepository.findAllWithDetailsByLearnerId(learner.getId())).thenReturn(List.of());
        when(assignmentRepository.findAllWithDetailsByMentorId(learner.getId())).thenReturn(List.of());

        AssignmentAnalyticsResponse invalidRoleRes = analyticsService.getMyAnalytics("OTHER");
        assertEquals("LEARNER", invalidRoleRes.getRole());
        verify(assignmentRepository).findAllWithDetailsByLearnerId(learner.getId());

        AssignmentAnalyticsResponse mentorRes = analyticsService.getMyAnalytics("mentor");
        assertEquals("MENTOR", mentorRes.getRole());
        verify(assignmentRepository).findAllWithDetailsByMentorId(learner.getId());
        verifyNoInteractions(submissionRepository);
    }
}
