package com.hourlink.assignment.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.dto.request.AiGenerateAssignmentRequest;
import com.hourlink.assignment.dto.response.AiGeneratedAssignmentResponse;
import com.hourlink.assignment.dto.response.AiGradeSuggestionResponse;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.entity.AssignmentCriterion;
import com.hourlink.assignment.entity.AssignmentSubmission;
import com.hourlink.assignment.enums.AssignmentType;
import com.hourlink.assignment.enums.GradingMode;
import com.hourlink.assignment.repository.AssignmentCriterionRepository;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AssignmentAiCopilotServiceTest {

    @Mock
    private AssignmentRepository assignmentRepository;
    @Mock
    private AssignmentCriterionRepository criterionRepository;
    @Mock
    private AssignmentSubmissionRepository submissionRepository;
    @Mock
    private AppointmentRepository appointmentRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private HttpClient httpClient;
    @Mock
    private HttpResponse<String> httpResponse;

    private ObjectMapper objectMapper;
    private BaremTemplateProvider baremTemplateProvider;
    private User mentor;
    private User learner;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        baremTemplateProvider = new BaremTemplateProvider();

        mentor = new User();
        mentor.setId(UUID.randomUUID());
        mentor.setEmail("mentor@hourlink.vn");
        mentor.setFullName("Mentor A");

        learner = new User();
        learner.setId(UUID.randomUUID());
        learner.setEmail("learner@hourlink.vn");
        learner.setFullName("Học viên B");

        authenticateAs(mentor.getEmail());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void authenticateAs(String email) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(email, "n/a", List.of())
        );
    }

    private AssignmentAiCopilotService createService(String apiKey) {
        return new AssignmentAiCopilotService(
                assignmentRepository,
                criterionRepository,
                submissionRepository,
                appointmentRepository,
                userRepository,
                baremTemplateProvider,
                objectMapper,
                httpClient,
                apiKey,
                "gemini-2.0-flash",
                "https://generativelanguage.googleapis.com/v1beta"
        );
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateAssignmentDraftUsesGeminiWhenApiKeyConfigured() throws Exception {
        AssignmentAiCopilotService service = createService("test-api-key");
        when(userRepository.findByEmail(mentor.getEmail())).thenReturn(Optional.of(mentor));

        String geminiJson = """
                {
                  "candidates": [{
                    "content": {
                      "parts": [{
                        "text": "{\\"title\\": \\"Luyện nghe hội thoại N3\\", \\"description\\": \\"Nghe đoạn hội thoại và tóm tắt 5 ý chính.\\", \\"passingScore\\": 6.0, \\"criteria\\": [{\\"name\\": \\"Nghe hiểu ý chính\\", \\"description\\": \\"Nắm đủ thông tin\\", \\"maxScore\\": 6.0}, {\\"name\\": \\"Diễn đạt lại\\", \\"description\\": \\"Trình bày mạch lạc\\", \\"maxScore\\": 4.0}]}"
                      }]
                    }
                  }]
                }
                """;
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(geminiJson);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(httpResponse);

        AiGeneratedAssignmentResponse res = service.generateAssignmentDraft(
                AiGenerateAssignmentRequest.builder()
                        .skillTitle("Tiếng Nhật N3")
                        .categoryName("Ngôn ngữ")
                        .assignmentType(AssignmentType.PRACTICE)
                        .difficulty("INTERMEDIATE")
                        .includeBarem(true)
                        .build()
        );

        assertEquals("GEMINI", res.getSource());
        assertEquals("Luyện nghe hội thoại N3", res.getTitle());
        assertEquals(GradingMode.CRITERIA_SUM, res.getGradingMode());
        assertEquals(new BigDecimal("10.00"), res.getMaxScore());
        assertEquals(new BigDecimal("6.00"), res.getPassingScore());
        assertEquals(2, res.getCriteria().size());
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateAssignmentDraftFallsBackToRuleBasedWhenGeminiFails() throws Exception {
        AssignmentAiCopilotService service = createService("test-api-key");
        when(userRepository.findByEmail(mentor.getEmail())).thenReturn(Optional.of(mentor));
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("Timeout"));

        AiGeneratedAssignmentResponse res = service.generateAssignmentDraft(
                AiGenerateAssignmentRequest.builder()
                        .skillTitle("Java Spring Boot")
                        .difficulty("ADVANCED")
                        .focusNotes("Tập trung REST API và Validation")
                        .includeBarem(true)
                        .build()
        );

        assertEquals("RULE_BASED", res.getSource());
        assertTrue(res.getTitle().startsWith("[Nâng cao]"));
        assertTrue(res.getDescription().contains("Tập trung REST API và Validation"));
        assertEquals(GradingMode.CRITERIA_SUM, res.getGradingMode());
        assertEquals(new BigDecimal("6.00"), res.getPassingScore());
        assertTrue(res.getCriteria().size() >= 2);
    }

    @Test
    void generateAssignmentDraftBlocksNonMentorOfAppointment() {
        AssignmentAiCopilotService service = createService("");
        authenticateAs(learner.getEmail());
        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));

        UUID apptId = UUID.randomUUID();
        Appointment appt = new Appointment();
        appt.setId(apptId);
        appt.setProvider(mentor);
        appt.setReceiver(learner);
        when(appointmentRepository.findById(apptId)).thenReturn(Optional.of(appt));

        AppException ex = assertThrows(AppException.class, () ->
                service.generateAssignmentDraft(AiGenerateAssignmentRequest.builder()
                        .appointmentId(apptId)
                        .build()));
        assertEquals(ErrorCode.ACCESS_DENIED, ex.getErrorCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void suggestGradeClampsGeminiScoresAndMentionsAttachments() throws Exception {
        AssignmentAiCopilotService service = createService("test-api-key");
        when(userRepository.findByEmail(mentor.getEmail())).thenReturn(Optional.of(mentor));

        UUID assignmentId = UUID.randomUUID();
        UUID submissionId = UUID.randomUUID();
        UUID crit1Id = UUID.randomUUID();
        UUID crit2Id = UUID.randomUUID();

        Assignment assignment = Assignment.builder()
                .mentor(mentor)
                .learner(learner)
                .title("Luyện nói N3")
                .description("Ghi âm hội thoại 2 phút")
                .gradingMode(GradingMode.CRITERIA_SUM)
                .maxScore(new BigDecimal("10.00"))
                .passingScore(new BigDecimal("5.00"))
                .build();
        assignment.setId(assignmentId);

        AssignmentCriterion c1 = AssignmentCriterion.builder()
                .assignment(assignment).orderIndex(1).name("Phát âm").maxScore(new BigDecimal("4.00")).build();
        c1.setId(crit1Id);
        AssignmentCriterion c2 = AssignmentCriterion.builder()
                .assignment(assignment).orderIndex(2).name("Ngữ pháp").maxScore(new BigDecimal("6.00")).build();
        c2.setId(crit2Id);

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(assignment)
                .attemptNo(1)
                .content("Em đã đọc bài và thu âm theo hướng dẫn.")
                .attachmentsJson("[{\"url\":\"https://cdn/audio.mp3\",\"name\":\"audio.mp3\",\"fileType\":\"AUDIO\"}]")
                .submittedAt(Instant.now())
                .late(false)
                .build();
        sub.setId(submissionId);

        when(assignmentRepository.findByIdAndDeletedFalse(assignmentId)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findById(submissionId)).thenReturn(Optional.of(sub));
        when(criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(assignmentId)).thenReturn(List.of(c1, c2));

        // Cố tình cho Gemini trả điểm mục 1 vượt maxScore (9.5 > 4.0) để test cơ chế kẹp điểm an toàn
        String geminiPayload = """
                {
                  "candidates": [{
                    "content": {
                      "parts": [{
                        "text": "{\\"suggestedRawScore\\": 99.0, \\"criterionSuggestions\\": [{\\"criterionId\\": \\"%s\\", \\"suggestedScore\\": 9.5, \\"comment\\": \\"Phát âm rõ\\"}, {\\"criterionId\\": \\"%s\\", \\"suggestedScore\\": 4.5, \\"comment\\": \\"Ngữ pháp ổn\\"}], \\"strengths\\": \\"Hoàn thành đầy đủ\\", \\"improvements\\": \\"Chú ý ngữ điệu\\", \\"mentorFeedback\\": \\"Bài làm tốt, tiếp tục phát huy.\\"}"
                      }]
                    }
                  }]
                }
                """.formatted(crit1Id, crit2Id);

        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(geminiPayload);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(httpResponse);

        AiGradeSuggestionResponse res = service.suggestGrade(assignmentId, submissionId);

        assertEquals("GEMINI", res.getSource());
        assertEquals(new BigDecimal("8.50"), res.getSuggestedRawScore()); // 4.00 (clamped) + 4.50
        assertEquals(new BigDecimal("8.50"), res.getSuggestedNormalizedScore());
        assertEquals(2, res.getCriterionSuggestions().size());
        assertEquals(new BigDecimal("4.00"), res.getCriterionSuggestions().get(0).getSuggestedScore());
        assertEquals(new BigDecimal("4.50"), res.getCriterionSuggestions().get(1).getSuggestedScore());
        assertTrue(res.getSummaryNote().contains("1 tệp đính kèm"));
    }

    @Test
    void suggestGradeBlocksLearnerAndWorksWithRuleBasedFallbackForMentor() {
        AssignmentAiCopilotService service = createService("");

        UUID assignmentId = UUID.randomUUID();
        UUID submissionId = UUID.randomUUID();
        Assignment assignment = Assignment.builder()
                .mentor(mentor)
                .learner(learner)
                .title("Bài tập React")
                .description("Xây dựng TodoList")
                .gradingMode(GradingMode.TOTAL_SCORE)
                .maxScore(new BigDecimal("20.00"))
                .passingScore(new BigDecimal("5.00"))
                .build();
        assignment.setId(assignmentId);

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(assignment)
                .attemptNo(1)
                .content("Em đã triển khai đầy đủ chức năng thêm, sửa, xóa và lọc công việc theo trạng thái bằng React Hooks.")
                .submissionLink("https://github.com/example/todo")
                .submittedAt(Instant.now())
                .late(false)
                .build();
        sub.setId(submissionId);

        when(assignmentRepository.findByIdAndDeletedFalse(assignmentId)).thenReturn(Optional.of(assignment));

        // 1. Học viên gọi → 403
        authenticateAs(learner.getEmail());
        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));
        AppException denied = assertThrows(AppException.class, () -> service.suggestGrade(assignmentId, submissionId));
        assertEquals(ErrorCode.ACCESS_DENIED, denied.getErrorCode());

        // 2. Mentor gọi (không có API key) → RULE_BASED minh bạch, điểm nằm trong [0, 20]
        authenticateAs(mentor.getEmail());
        when(userRepository.findByEmail(mentor.getEmail())).thenReturn(Optional.of(mentor));
        when(submissionRepository.findById(submissionId)).thenReturn(Optional.of(sub));
        when(criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(assignmentId)).thenReturn(List.of());

        AiGradeSuggestionResponse res = service.suggestGrade(assignmentId, submissionId);
        assertEquals("RULE_BASED", res.getSource());
        assertTrue(res.getSuggestedRawScore().compareTo(BigDecimal.ZERO) >= 0);
        assertTrue(res.getSuggestedRawScore().compareTo(new BigDecimal("20.00")) <= 0);
        assertTrue(res.getSuggestedNormalizedScore().compareTo(new BigDecimal("10.00")) <= 0);
        assertTrue(res.getSummaryNote().contains("GEMINI_API_KEY"));
        assertTrue(res.getSummaryNote().contains("liên kết ngoài"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void suggestGradeReportsGeminiErrorInsteadOfMissingKeyWhenApiFails() throws Exception {
        AssignmentAiCopilotService service = createService("configured-api-key");
        UUID assignmentId = UUID.randomUUID();
        UUID submissionId = UUID.randomUUID();
        Assignment assignment = Assignment.builder()
                .mentor(mentor)
                .learner(learner)
                .title("Bài tập N3")
                .description("Luyện đọc hiểu")
                .gradingMode(GradingMode.TOTAL_SCORE)
                .maxScore(new BigDecimal("10.00"))
                .passingScore(new BigDecimal("5.00"))
                .build();
        assignment.setId(assignmentId);

        AssignmentSubmission sub = AssignmentSubmission.builder()
                .assignment(assignment)
                .attemptNo(1)
                .content("Em đã làm xong bài tập đọc hiểu.")
                .submittedAt(Instant.now())
                .late(false)
                .build();
        sub.setId(submissionId);

        when(userRepository.findByEmail(mentor.getEmail())).thenReturn(Optional.of(mentor));
        when(assignmentRepository.findByIdAndDeletedFalse(assignmentId)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findById(submissionId)).thenReturn(Optional.of(sub));
        when(criterionRepository.findAllByAssignment_IdOrderByOrderIndexAsc(assignmentId)).thenReturn(List.of());
        when(httpResponse.statusCode()).thenReturn(404);
        when(httpResponse.body()).thenReturn("{\"error\":{\"message\":\"Model not found\"}}");
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(httpResponse);

        AiGradeSuggestionResponse res = service.suggestGrade(assignmentId, submissionId);
        assertEquals("RULE_BASED", res.getSource());
        assertFalse(res.getSummaryNote().contains("chưa cấu hình GEMINI_API_KEY"));
        assertTrue(res.getSummaryNote().contains("HTTP 404"));
    }
}

