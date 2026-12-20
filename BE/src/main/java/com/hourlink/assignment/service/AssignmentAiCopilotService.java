package com.hourlink.assignment.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.dto.request.AiGenerateAssignmentRequest;
import com.hourlink.assignment.dto.request.AttachmentDto;
import com.hourlink.assignment.dto.response.AiGeneratedAssignmentResponse;
import com.hourlink.assignment.dto.response.AiGeneratedAssignmentResponse.SuggestedCriterion;
import com.hourlink.assignment.dto.response.AiGradeSuggestionResponse;
import com.hourlink.assignment.dto.response.AiGradeSuggestionResponse.SuggestedCriterionScore;
import com.hourlink.assignment.dto.response.BaremTemplateResponse;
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
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

/**
 * AssignmentAiCopilotService — Trợ lý AI hỗ trợ Mentor:
 * 1) Soạn đề bài tập & barem chấm điểm theo kỹ năng, mức độ và trọng tâm buổi học.
 * 2) Đọc bài nộp của học viên để gợi ý điểm số, điểm mạnh, điểm cần cải thiện và nhận xét nháp.
 *
 * <p>Sử dụng Gemini API khi {@code gemini.api-key} được cấu hình. Khi chưa cấu hình hoặc Gemini
 * gặp sự cố mạng, tự động chuyển sang bộ phân tích mẫu nội bộ ({@code RULE_BASED}) và gắn nhãn
 * nguồn minh bạch trong phản hồi.</p>
 */
@Slf4j
@Service
@Transactional(readOnly = true)
public class AssignmentAiCopilotService {

    static final String SOURCE_GEMINI = "GEMINI";
    static final String SOURCE_RULE_BASED = "RULE_BASED";
    static final String RULE_MODEL_NAME = "hourlink-rule-copilot";

    private static final BigDecimal TEN = new BigDecimal("10.00");
    private static final BigDecimal MIN_CRITERION_SCORE = new BigDecimal("0.50");

    private final AssignmentRepository assignmentRepository;
    private final AssignmentCriterionRepository criterionRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final AppointmentRepository appointmentRepository;
    private final UserRepository userRepository;
    private final BaremTemplateProvider baremTemplateProvider;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String model;
    private final String baseUrl;

    @Autowired
    public AssignmentAiCopilotService(
            AssignmentRepository assignmentRepository,
            AssignmentCriterionRepository criterionRepository,
            AssignmentSubmissionRepository submissionRepository,
            AppointmentRepository appointmentRepository,
            UserRepository userRepository,
            BaremTemplateProvider baremTemplateProvider,
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:}") String apiKey,
            @Value("${gemini.model:gemini-3.5-flash-lite}") String model,
            @Value("${gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl
    ) {
        this(
                assignmentRepository,
                criterionRepository,
                submissionRepository,
                appointmentRepository,
                userRepository,
                baremTemplateProvider,
                objectMapper,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                apiKey,
                model,
                baseUrl
        );
    }

    AssignmentAiCopilotService(
            AssignmentRepository assignmentRepository,
            AssignmentCriterionRepository criterionRepository,
            AssignmentSubmissionRepository submissionRepository,
            AppointmentRepository appointmentRepository,
            UserRepository userRepository,
            BaremTemplateProvider baremTemplateProvider,
            ObjectMapper objectMapper,
            HttpClient httpClient,
            String apiKey,
            String model,
            String baseUrl
    ) {
        this.assignmentRepository = assignmentRepository;
        this.criterionRepository = criterionRepository;
        this.submissionRepository = submissionRepository;
        this.appointmentRepository = appointmentRepository;
        this.userRepository = userRepository;
        this.baremTemplateProvider = baremTemplateProvider;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
        this.apiKey = apiKey;
        this.model = model;
        this.baseUrl = baseUrl;
    }

    // ─── 1. AI Gợi ý đề bài tập & barem ────────────────────────────────────────

    public AiGeneratedAssignmentResponse generateAssignmentDraft(AiGenerateAssignmentRequest request) {
        User currentUser = getCurrentUser();

        String skillTitle = trimOrNull(request.getSkillTitle());
        String categoryName = trimOrNull(request.getCategoryName());
        String appointmentContext = null;

        if (request.getAppointmentId() != null) {
            Appointment appt = appointmentRepository.findById(request.getAppointmentId())
                    .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
            if (appt.getProvider() == null || !appt.getProvider().getId().equals(currentUser.getId())) {
                throw new AppException(ErrorCode.ACCESS_DENIED, "Chỉ người hướng dẫn của buổi học mới có thể dùng trợ lý soạn đề");
            }
            if (skillTitle == null) {
                if (appt.getSkill() != null && appt.getSkill().getName() != null) {
                    skillTitle = appt.getSkill().getName();
                } else {
                    skillTitle = appt.getTitle();
                }
            }
            if (categoryName == null && appt.getSkill() != null && appt.getSkill().getCategory() != null) {
                categoryName = appt.getSkill().getCategory().getName();
            }
            appointmentContext = appt.getTitle()
                    + (appt.getDescription() != null && !appt.getDescription().isBlank()
                    ? " — " + appt.getDescription().trim() : "");
        }

        AssignmentType type = request.getAssignmentType() != null
                ? request.getAssignmentType() : AssignmentType.PRACTICE;
        String difficulty = normalizeDifficulty(request.getDifficulty());
        String focusNotes = trimOrNull(request.getFocusNotes());
        boolean includeBarem = request.getIncludeBarem() == null || request.getIncludeBarem();

        if (hasApiKey()) {
            try {
                String prompt = buildGeneratePrompt(skillTitle, categoryName, appointmentContext, type, difficulty, focusNotes, includeBarem);
                JsonNode json = callGeminiJson(prompt, 0.55, 2048);
                AiGeneratedAssignmentResponse parsed = parseGeneratedAssignment(json, type, includeBarem);
                if (parsed != null) {
                    return parsed;
                }
            } catch (Exception ex) {
                log.warn("Gemini generateAssignmentDraft lỗi (model={}), chuyển sang RULE_BASED: {}", model, ex.getMessage());
            }
        }

        return buildRuleBasedAssignmentDraft(skillTitle, categoryName, type, difficulty, focusNotes, includeBarem);
    }

    // ─── 2. AI Gợi ý chấm điểm & nhận xét bài nộp ─────────────────────────────

    public AiGradeSuggestionResponse suggestGrade(UUID assignmentId, UUID submissionId) {
        User currentUser = getCurrentUser();
        Assignment assignment = assignmentRepository.findByIdAndDeletedFalse(assignmentId)
                .orElseThrow(() -> new AppException(ErrorCode.ASSIGNMENT_NOT_FOUND));

        if (assignment.getMentor() == null || !assignment.getMentor().getId().equals(currentUser.getId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED, "Chỉ người hướng dẫn mới được sử dụng trợ lý chấm bài");
        }

        AssignmentSubmission submission = submissionRepository.findById(submissionId)
                .orElseThrow(() -> new AppException(ErrorCode.SUBMISSION_NOT_FOUND));
        if (!submission.getAssignment().getId().equals(assignment.getId())) {
            throw new AppException(ErrorCode.SUBMISSION_NOT_FOUND);
        }

        List<AssignmentCriterion> criteria = criterionRepository
                .findAllByAssignment_IdOrderByOrderIndexAsc(assignment.getId());
        List<AttachmentDto> attachments = readAttachmentsJson(submission.getAttachmentsJson());

        String fallbackReason = null;
        if (hasApiKey()) {
            try {
                String prompt = buildGradingPrompt(assignment, criteria, submission, attachments);
                JsonNode json = callGeminiJson(prompt, 0.25, 2048);
                AiGradeSuggestionResponse parsed = parseGradeSuggestion(json, assignment, criteria, attachments, submission);
                if (parsed != null) {
                    return parsed;
                }
                fallbackReason = "Phản hồi AI không đúng định dạng";
            } catch (Exception ex) {
                log.warn("Gemini suggestGrade lỗi (model={}), chuyển sang RULE_BASED: {}", model, ex.getMessage());
                fallbackReason = ex.getMessage();
            }
        }

        return buildRuleBasedGradeSuggestion(assignment, criteria, submission, attachments, fallbackReason);
    }

    // ─── Gemini JSON Helper ────────────────────────────────────────────────────

    private boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    JsonNode callGeminiJson(String userPrompt, double temperature, int maxTokens) throws Exception {
        String url = "%s/models/%s:generateContent".formatted(baseUrl, model);

        ObjectNode root = objectMapper.createObjectNode();
        root.putObject("systemInstruction")
                .putArray("parts")
                .addObject()
                .put("text", "Bạn là trợ lý sư phạm chuyên nghiệp của nền tảng trao đổi kỹ năng HourLink. "
                        + "Luôn trả lời hoàn toàn bằng tiếng Việt tự nhiên, súc tích, chuẩn học thuật và trả về DUY NHẤT JSON hợp lệ đúng schema được yêu cầu.");

        ArrayNode contents = root.putArray("contents");
        ObjectNode userTurn = contents.addObject();
        userTurn.put("role", "user");
        userTurn.putArray("parts").addObject().put("text", userPrompt);

        ObjectNode genCfg = root.putObject("generationConfig");
        genCfg.put("temperature", temperature);
        genCfg.put("maxOutputTokens", maxTokens);
        genCfg.put("responseMimeType", "application/json");

        HttpRequest httpRequest = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(root)))
                .build();

        HttpResponse<String> response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            String errBody = response.body() != null ? response.body() : "";
            String errDetail = extractGeminiErrorMessage(errBody);
            throw new IllegalStateException("Gemini HTTP " + response.statusCode()
                    + (errDetail != null ? ": " + errDetail : ""));
        }

        JsonNode body = objectMapper.readTree(response.body());
        JsonNode parts = body.path("candidates").path(0).path("content").path("parts");
        StringBuilder sb = new StringBuilder();
        for (JsonNode p : parts) {
            if (p.path("thought").asBoolean(false)) {
                continue;
            }
            sb.append(p.path("text").asText(""));
        }
        String rawJson = stripCodeFences(sb.toString());
        if (rawJson.isBlank()) {
            throw new IllegalStateException("Gemini trả về nội dung rỗng");
        }
        return objectMapper.readTree(rawJson);
    }

    static String stripCodeFences(String text) {
        if (text == null) return "";
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            int lastFence = trimmed.lastIndexOf("```");
            if (lastFence >= 0) {
                trimmed = trimmed.substring(0, lastFence);
            }
        }
        return trimmed.trim();
    }

    // ─── Prompt Builders ───────────────────────────────────────────────────────

    private String buildGeneratePrompt(
            String skillTitle,
            String categoryName,
            String appointmentContext,
            AssignmentType type,
            String difficulty,
            String focusNotes,
            boolean includeBarem
    ) {
        String typeVi = switch (type) {
            case PREPARATION -> "Chuẩn bị trước buổi học";
            case ASSESSMENT -> "Kiểm tra đánh giá";
            default -> "Thực hành sau buổi học";
        };
        String diffVi = switch (difficulty) {
            case "BASIC" -> "Cơ bản (người mới bắt đầu)";
            case "ADVANCED" -> "Nâng cao (vận dụng sâu)";
            default -> "Trung bình (thực hành chuẩn)";
        };

        return """
                Hãy soạn 1 bài tập thực tế cho học viên trên HourLink dựa trên ngữ cảnh sau:
                - Kỹ năng / chủ đề: %s
                - Danh mục: %s
                - Ngữ cảnh buổi học: %s
                - Loại bài tập: %s
                - Độ khó: %s
                - Trọng tâm bổ sung của mentor: %s
                - Yêu cầu barem chi tiết: %s

                Trả về JSON đúng cấu trúc sau:
                {
                  "title": "Tiêu đề ngắn gọn, rõ ràng (tối đa 120 ký tự)",
                  "description": "Đề bài chi tiết gồm mục tiêu, các bước thực hiện gạch đầu dòng và sản phẩm cần nộp",
                  "passingScore": 5.0,
                  "criteria": [
                    { "name": "Tên mục ngắn gọn", "description": "Tiêu chí đánh giá cụ thể", "maxScore": 4.0 }
                  ]
                }
                Quy tắc bắt buộc:
                - Nếu yêu cầu barem = true: tạo 3 đến 4 mục trong "criteria", tổng "maxScore" bằng đúng 10.0, mỗi mục >= 1.0.
                - Nếu yêu cầu barem = false: trả về "criteria": [].
                - passingScore trong khoảng 5.0 đến 7.0.
                """.formatted(
                skillTitle != null ? skillTitle : "Kỹ năng buổi học",
                categoryName != null ? categoryName : "Chung",
                appointmentContext != null ? appointmentContext : "Trao đổi kỹ năng 1-1",
                typeVi,
                diffVi,
                focusNotes != null ? focusNotes : "Không có yêu cầu bổ sung",
                includeBarem ? "true" : "false"
        );
    }

    private String buildGradingPrompt(
            Assignment assignment,
            List<AssignmentCriterion> criteria,
            AssignmentSubmission submission,
            List<AttachmentDto> attachments
    ) {
        StringBuilder criteriaBlock = new StringBuilder();
        boolean isBarem = assignment.getGradingMode() == GradingMode.CRITERIA_SUM && !criteria.isEmpty();
        if (isBarem) {
            for (AssignmentCriterion c : criteria) {
                criteriaBlock.append("- id=\"").append(c.getId())
                        .append("\" | tên=\"").append(c.getName())
                        .append("\" | điểm tối đa=").append(c.getMaxScore());
                if (c.getDescription() != null && !c.getDescription().isBlank()) {
                    criteriaBlock.append(" | mô tả=\"").append(c.getDescription()).append("\"");
                }
                criteriaBlock.append("\n");
            }
        }

        StringBuilder attBlock = new StringBuilder();
        if (attachments.isEmpty()) {
            attBlock.append("Không có tệp đính kèm");
        } else {
            for (AttachmentDto a : attachments) {
                attBlock.append("- ").append(a.getName())
                        .append(" (").append(a.getFileType() != null ? a.getFileType() : "FILE").append(")\n");
            }
        }

        return """
                Hãy hỗ trợ mentor đánh giá bài nộp sau một cách khách quan, mang tính xây dựng:
                [ĐỀ BÀI]
                - Tiêu đề: %s
                - Yêu cầu: %s
                - Chế độ chấm: %s (Thang điểm tối đa: %s, Ngưỡng đạt quy đổi thang 10: %s)
                %s

                [BÀI NỘP CỦA HỌC VIÊN — Lần nộp #%d%s]
                - Nội dung học viên viết:
                %s
                - Liên kết đính kèm: %s
                - Tệp đính kèm (AI chỉ thấy tên/loại tệp, không đọc nội dung tệp):
                %s

                Trả về JSON đúng cấu trúc:
                {
                  "suggestedRawScore": 8.0,
                  "criterionSuggestions": [
                    { "criterionId": "<UUID khớp chính xác>", "suggestedScore": 3.0, "comment": "Nhận xét ngắn cho mục này" }
                  ],
                  "strengths": "2-3 điểm làm tốt cụ thể (gạch đầu dòng ngắn)",
                  "improvements": "1-3 điểm cần cải thiện cụ thể (gạch đầu dòng ngắn)",
                  "mentorFeedback": "Đoạn nhận xét tổng quan lịch sự, khích lệ và rõ ràng cho học viên (2-4 câu)"
                }
                Quy tắc bắt buộc:
                - Nếu chế độ là CRITERIA_SUM: điền đầy đủ criterionSuggestions cho TẤT CẢ criterionId ở trên, mỗi suggestedScore trong [0, maxScore của mục], và suggestedRawScore bằng tổng các suggestedScore.
                - Nếu chế độ là TOTAL_SCORE: criterionSuggestions = [] và suggestedRawScore trong [0, %s].
                - Không bịa nội dung của file/link mà bạn chưa đọc trực tiếp.
                """.formatted(
                assignment.getTitle(),
                assignment.getDescription(),
                assignment.getGradingMode().name(),
                assignment.getMaxScore(),
                assignment.getPassingScore(),
                isBarem ? ("[BAREM CHẤM ĐIỂM]\n" + criteriaBlock) : "",
                submission.getAttemptNo(),
                submission.isLate() ? " (Nộp trễ)" : "",
                submission.getContent() != null && !submission.getContent().isBlank()
                        ? submission.getContent().trim() : "(Học viên không nhập văn bản, chỉ nộp tệp/link)",
                submission.getSubmissionLink() != null && !submission.getSubmissionLink().isBlank()
                        ? submission.getSubmissionLink().trim() : "Không có",
                attBlock.toString().trim(),
                assignment.getMaxScore()
        );
    }

    // ─── Parsers & Validators ──────────────────────────────────────────────────

    private AiGeneratedAssignmentResponse parseGeneratedAssignment(
            JsonNode json,
            AssignmentType type,
            boolean includeBarem
    ) {
        String title = trimOrNull(json.path("title").asText(null));
        String description = trimOrNull(json.path("description").asText(null));
        if (title == null || description == null) {
            return null;
        }
        if (title.length() > 240) {
            title = title.substring(0, 240);
        }

        BigDecimal passing = clampScore(parseDecimal(json.path("passingScore"), new BigDecimal("5.00")),
                BigDecimal.ONE, TEN);

        List<SuggestedCriterion> criteria = new ArrayList<>();
        if (includeBarem && json.path("criteria").isArray()) {
            for (JsonNode node : json.path("criteria")) {
                if (criteria.size() >= 6) break;
                String name = trimOrNull(node.path("name").asText(null));
                if (name == null) continue;
                String desc = trimOrNull(node.path("description").asText(null));
                BigDecimal max = clampScore(parseDecimal(node.path("maxScore"), new BigDecimal("2.50")),
                        MIN_CRITERION_SCORE, new BigDecimal("100.00"));
                criteria.add(SuggestedCriterion.builder()
                        .name(name.length() > 115 ? name.substring(0, 115) : name)
                        .description(desc != null && desc.length() > 380 ? desc.substring(0, 380) : desc)
                        .maxScore(max)
                        .build());
            }
        }

        boolean useBarem = includeBarem && criteria.size() >= 2;
        BigDecimal totalMax = useBarem
                ? criteria.stream().map(SuggestedCriterion::getMaxScore).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP)
                : TEN;

        return AiGeneratedAssignmentResponse.builder()
                .title(title)
                .description(description)
                .assignmentType(type)
                .gradingMode(useBarem ? GradingMode.CRITERIA_SUM : GradingMode.TOTAL_SCORE)
                .maxScore(totalMax)
                .passingScore(passing)
                .criteria(useBarem ? criteria : List.of())
                .source(SOURCE_GEMINI)
                .model(model)
                .build();
    }

    private AiGradeSuggestionResponse parseGradeSuggestion(
            JsonNode json,
            Assignment assignment,
            List<AssignmentCriterion> criteria,
            List<AttachmentDto> attachments,
            AssignmentSubmission submission
    ) {
        boolean isBarem = assignment.getGradingMode() == GradingMode.CRITERIA_SUM && !criteria.isEmpty();
        BigDecimal maxScore = assignment.getMaxScore() != null && assignment.getMaxScore().compareTo(BigDecimal.ZERO) > 0
                ? assignment.getMaxScore() : TEN;

        List<SuggestedCriterionScore> criterionSuggestions = new ArrayList<>();
        BigDecimal rawScore;

        if (isBarem) {
            Map<UUID, JsonNode> byId = new HashMap<>();
            if (json.path("criterionSuggestions").isArray()) {
                for (JsonNode n : json.path("criterionSuggestions")) {
                    String idStr = trimOrNull(n.path("criterionId").asText(null));
                    if (idStr != null) {
                        try {
                            byId.put(UUID.fromString(idStr), n);
                        } catch (IllegalArgumentException ignored) {
                            // Bỏ qua ID không hợp lệ từ model
                        }
                    }
                }
            }
            BigDecimal sum = BigDecimal.ZERO;
            for (AssignmentCriterion c : criteria) {
                JsonNode match = byId.get(c.getId());
                BigDecimal defaultCrit = c.getMaxScore().multiply(new BigDecimal("0.70")).setScale(2, RoundingMode.HALF_UP);
                BigDecimal score = match != null
                        ? clampScore(parseDecimal(match.path("suggestedScore"), defaultCrit), BigDecimal.ZERO, c.getMaxScore())
                        : defaultCrit;
                String comment = match != null ? trimOrNull(match.path("comment").asText(null)) : null;
                criterionSuggestions.add(SuggestedCriterionScore.builder()
                        .criterionId(c.getId())
                        .criterionName(c.getName())
                        .criterionMaxScore(c.getMaxScore())
                        .suggestedScore(score)
                        .comment(comment)
                        .build());
                sum = sum.add(score);
            }
            rawScore = sum.setScale(2, RoundingMode.HALF_UP);
        } else {
            BigDecimal fallbackRaw = maxScore.multiply(new BigDecimal("0.75")).setScale(2, RoundingMode.HALF_UP);
            rawScore = clampScore(parseDecimal(json.path("suggestedRawScore"), fallbackRaw), BigDecimal.ZERO, maxScore);
        }

        BigDecimal normalized = normalizeToTen(rawScore, maxScore);
        String strengths = trimOrNull(json.path("strengths").asText(null));
        String improvements = trimOrNull(json.path("improvements").asText(null));
        String feedback = trimOrNull(json.path("mentorFeedback").asText(null));
        if (feedback == null) {
            feedback = "AI đã đánh giá sơ bộ bài nộp đạt khoảng " + normalized.stripTrailingZeros().toPlainString()
                    + "/10. Mentor vui lòng xem lại trước khi chốt điểm.";
        }

        return AiGradeSuggestionResponse.builder()
                .suggestedRawScore(rawScore)
                .suggestedNormalizedScore(normalized)
                .criterionSuggestions(criterionSuggestions)
                .strengths(strengths)
                .improvements(improvements)
                .mentorFeedback(feedback)
                .summaryNote(buildSummaryNote(SOURCE_GEMINI, attachments, submission, null))
                .source(SOURCE_GEMINI)
                .model(model)
                .build();
    }

    // ─── Rule-based Fallback (minh bạch khi chưa có GEMINI_API_KEY) ────────────

    private AiGeneratedAssignmentResponse buildRuleBasedAssignmentDraft(
            String skillTitle,
            String categoryName,
            AssignmentType type,
            String difficulty,
            String focusNotes,
            boolean includeBarem
    ) {
        BaremTemplateResponse tpl = baremTemplateProvider.suggestTemplate(categoryName, skillTitle);

        String diffPrefix = switch (difficulty) {
            case "BASIC" -> "[Cơ bản] ";
            case "ADVANCED" -> "[Nâng cao] ";
            default -> "";
        };
        String typeHint = switch (type) {
            case PREPARATION -> "\n• Mục tiêu chuẩn bị trước buổi học: đọc trước tài liệu, ghi chú ít nhất 3 câu hỏi cần giải đáp trong buổi học.";
            case ASSESSMENT -> "\n• Yêu cầu đánh giá: tự thực hiện độc lập không sao chép, trình bày rõ cách làm để mentor chấm điểm chính xác.";
            default -> "";
        };
        String focusHint = focusNotes != null
                ? "\n• Trọng tâm cần ưu tiên: " + focusNotes
                : "";

        List<SuggestedCriterion> criteria = includeBarem
                ? tpl.getCriteria().stream()
                .map(c -> SuggestedCriterion.builder()
                        .name(c.getName())
                        .description(c.getDescription())
                        .maxScore(c.getMaxScore())
                        .build())
                .toList()
                : List.of();

        return AiGeneratedAssignmentResponse.builder()
                .title(diffPrefix + tpl.getSuggestedTitle())
                .description(tpl.getSuggestedDescription() + typeHint + focusHint)
                .assignmentType(type)
                .gradingMode(includeBarem && criteria.size() >= 2 ? GradingMode.CRITERIA_SUM : GradingMode.TOTAL_SCORE)
                .maxScore(includeBarem && criteria.size() >= 2 ? tpl.getTotalMaxScore() : TEN)
                .passingScore("ADVANCED".equals(difficulty) ? new BigDecimal("6.00") : new BigDecimal("5.00"))
                .criteria(criteria)
                .source(SOURCE_RULE_BASED)
                .model(RULE_MODEL_NAME)
                .build();
    }

    private AiGradeSuggestionResponse buildRuleBasedGradeSuggestion(
            Assignment assignment,
            List<AssignmentCriterion> criteria,
            AssignmentSubmission submission,
            List<AttachmentDto> attachments,
            String fallbackReason
    ) {
        String content = submission.getContent() != null ? submission.getContent().trim() : "";
        int wordCount = content.isBlank() ? 0 : content.split("\\s+").length;
        boolean hasLink = submission.getSubmissionLink() != null && !submission.getSubmissionLink().isBlank();
        int attachmentCount = attachments.size();

        // Tỉ lệ hoàn thiện ước tính khách quan từ tín hiệu bài nộp (0.50 -> 0.85)
        double ratio = 0.55;
        if (wordCount >= 80) ratio += 0.15;
        else if (wordCount >= 30) ratio += 0.10;
        else if (wordCount >= 10) ratio += 0.05;

        if (attachmentCount > 0) ratio += 0.10;
        if (hasLink) ratio += 0.05;
        if (submission.isLate()) ratio -= 0.05;
        ratio = Math.max(0.45, Math.min(0.85, ratio));

        boolean isBarem = assignment.getGradingMode() == GradingMode.CRITERIA_SUM && !criteria.isEmpty();
        BigDecimal maxScore = assignment.getMaxScore() != null && assignment.getMaxScore().compareTo(BigDecimal.ZERO) > 0
                ? assignment.getMaxScore() : TEN;

        List<SuggestedCriterionScore> criterionSuggestions = new ArrayList<>();
        BigDecimal rawScore;
        if (isBarem) {
            BigDecimal sum = BigDecimal.ZERO;
            for (AssignmentCriterion c : criteria) {
                BigDecimal sc = roundToQuarter(c.getMaxScore().multiply(BigDecimal.valueOf(ratio)));
                sc = clampScore(sc, BigDecimal.ZERO, c.getMaxScore());
                criterionSuggestions.add(SuggestedCriterionScore.builder()
                        .criterionId(c.getId())
                        .criterionName(c.getName())
                        .criterionMaxScore(c.getMaxScore())
                        .suggestedScore(sc)
                        .comment("Mentor vui lòng đối chiếu bài làm theo tiêu chí \"" + c.getName() + "\".")
                        .build());
                sum = sum.add(sc);
            }
            rawScore = sum.setScale(2, RoundingMode.HALF_UP);
        } else {
            rawScore = clampScore(roundToQuarter(maxScore.multiply(BigDecimal.valueOf(ratio))), BigDecimal.ZERO, maxScore);
        }

        BigDecimal normalized = normalizeToTen(rawScore, maxScore);

        List<String> strengthList = new ArrayList<>();
        if (!submission.isLate()) {
            strengthList.add("Nộp bài đúng hạn, chủ động hoàn thành yêu cầu.");
        }
        if (wordCount >= 30) {
            strengthList.add("Có phần trình bày nội dung tương đối đầy đủ (" + wordCount + " từ).");
        }
        if (attachmentCount > 0 || hasLink) {
            strengthList.add("Có đính kèm " + (attachmentCount > 0 ? attachmentCount + " tệp minh chứng" : "liên kết bài làm") + " rõ ràng.");
        }
        if (strengthList.isEmpty()) {
            strengthList.add("Đã gửi bài nộp lên hệ thống để mentor đánh giá.");
        }

        List<String> improveList = new ArrayList<>();
        if (wordCount < 20) {
            improveList.add("Nên bổ sung thêm phần mô tả/giải thích ngắn gọn quá trình làm bài.");
        }
        if (submission.isLate()) {
            improveList.add("Chú ý sắp xếp thời gian để nộp bài đúng hạn ở các buổi tiếp theo.");
        }
        if (improveList.isEmpty()) {
            improveList.add("Kiểm tra kỹ lại từng yêu cầu chi tiết trong đề bài để đạt điểm tối đa.");
        }

        String feedback = "Cảm ơn bạn đã nộp bài \"" + assignment.getTitle() + "\" (lần " + submission.getAttemptNo() + "). "
                + String.join(" ", strengthList) + " "
                + "Gợi ý cải thiện: " + String.join(" ", improveList);

        return AiGradeSuggestionResponse.builder()
                .suggestedRawScore(rawScore)
                .suggestedNormalizedScore(normalized)
                .criterionSuggestions(criterionSuggestions)
                .strengths("• " + String.join("\n• ", strengthList))
                .improvements("• " + String.join("\n• ", improveList))
                .mentorFeedback(feedback)
                .summaryNote(buildSummaryNote(SOURCE_RULE_BASED, attachments, submission, fallbackReason))
                .source(SOURCE_RULE_BASED)
                .model(RULE_MODEL_NAME)
                .build();
    }

    private String buildSummaryNote(
            String source,
            List<AttachmentDto> attachments,
            AssignmentSubmission submission,
            String fallbackReason
    ) {
        StringBuilder sb = new StringBuilder();
        if (SOURCE_GEMINI.equals(source)) {
            sb.append("Điểm và nhận xét được gợi ý bởi Gemini AI (").append(model).append(") — mentor hãy xem lại trước khi chốt điểm.");
        } else if (fallbackReason != null && !fallbackReason.isBlank()) {
            sb.append("Gemini AI tạm chưa phản hồi (").append(fallbackReason)
                    .append(") — đã dùng gợi ý nháp tự động, mentor vui lòng rà soát lại điểm.");
        } else {
            sb.append("Gợi ý nháp tự động (chưa cấu hình GEMINI_API_KEY) — mentor vui lòng đọc bài và điều chỉnh điểm thực tế.");
        }
        boolean hasLink = submission.getSubmissionLink() != null && !submission.getSubmissionLink().isBlank();
        if (!attachments.isEmpty() || hasLink) {
            sb.append(" Bài nộp có ");
            if (!attachments.isEmpty()) {
                sb.append(attachments.size()).append(" tệp đính kèm");
                if (hasLink) sb.append(" và ");
            }
            if (hasLink) {
                sb.append("liên kết ngoài");
            }
            sb.append(" — mentor nên mở kiểm tra trực tiếp.");
        }
        return sb.toString();
    }

    // ─── Utilities ─────────────────────────────────────────────────────────────

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }

    private String extractGeminiErrorMessage(String body) {
        if (body == null || body.isBlank()) return null;
        try {
            String msg = objectMapper.readTree(body).path("error").path("message").asText("").trim();
            if (msg.isBlank()) return null;
            return msg.length() > 140 ? msg.substring(0, 140) + "..." : msg;
        } catch (Exception ignored) {
            return null;
        }
    }

    private List<AttachmentDto> readAttachmentsJson(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static BigDecimal normalizeToTen(BigDecimal rawScore, BigDecimal maxScore) {
        if (maxScore == null || maxScore.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return rawScore.multiply(TEN).divide(maxScore, 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal parseDecimal(JsonNode node, BigDecimal fallback) {
        if (node == null || node.isMissingNode() || node.isNull()) return fallback;
        try {
            if (node.isNumber()) {
                return node.decimalValue().setScale(2, RoundingMode.HALF_UP);
            }
            String txt = node.asText("").trim().replace(',', '.');
            if (txt.isEmpty()) return fallback;
            return new BigDecimal(txt).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    private static BigDecimal clampScore(BigDecimal value, BigDecimal min, BigDecimal max) {
        if (value == null) return min.setScale(2, RoundingMode.HALF_UP);
        if (value.compareTo(min) < 0) return min.setScale(2, RoundingMode.HALF_UP);
        if (value.compareTo(max) > 0) return max.setScale(2, RoundingMode.HALF_UP);
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal roundToQuarter(BigDecimal value) {
        return value.multiply(new BigDecimal("4"))
                .setScale(0, RoundingMode.HALF_UP)
                .divide(new BigDecimal("4"), 2, RoundingMode.HALF_UP);
    }

    private static String normalizeDifficulty(String raw) {
        if (raw == null) return "INTERMEDIATE";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if ("BASIC".equals(up) || "ADVANCED".equals(up)) return up;
        return "INTERMEDIATE";
    }

    private static String trimOrNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
