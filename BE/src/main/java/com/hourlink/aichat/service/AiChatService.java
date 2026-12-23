package com.hourlink.aichat.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.hourlink.aichat.dto.AiActionCard;
import com.hourlink.aichat.dto.AiUserContextSnapshot;
import com.hourlink.aichat.dto.ChatStreamRequest;
import com.hourlink.common.util.SecurityUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

/**
 * Trợ lý AI Cá nhân hóa của HourLink — đọc ngữ cảnh chỉ-đọc từ dữ liệu thật của chính người dùng,
 * gọi Gemini (streamGenerateContent, alt=sse) và đẩy từng token + thẻ hành động (event {@code actions})
 * về client qua Server-Sent Events.
 *
 * <p>Khi chưa cấu hình {@code GEMINI_API_KEY} hoặc Gemini gặp lỗi trước khi gửi token đầu tiên,
 * service tự động chuyển sang {@link ContextAwareFallback} (vẫn dùng dữ liệu thật và phát Action Cards).</p>
 */
@Slf4j
@Service
public class AiChatService {

    static final String SYSTEM_PROMPT = """
            Bạn là "Trợ lý HourLink" — trợ lý AI cá nhân hóa trong ứng dụng HourLink, nền tảng trao đổi kỹ năng
            bằng Time Credit (giờ tín dụng), không dùng tiền mặt.
            Phạm vi hỗ trợ (trả lời tự do mọi câu hỏi liên quan, không giới hạn ở câu hỏi mẫu):
            - Toàn bộ tính năng HourLink: Yêu cầu hỗ trợ (AI phân loại & gợi ý theo độ khớp ngữ nghĩa 60%,
              lịch rảnh 20%, uy tín 20%), Kỹ năng & lịch rảnh theo tuần, Lịch hẹn QR/OTP, Bài tập & chấm điểm,
              Chat 1-1, Hoạt động cộng đồng, Báo cáo/chặn và phân xử tranh chấp Time Credit bởi Quản trị viên.
            - Dữ liệu cá nhân thật của chính người dùng được cung cấp bên dưới (ví TC, lịch hẹn, bài tập, tiến độ, mentor gợi ý).
            - Học tập & trao đổi kỹ năng nói chung: giải thích kiến thức, lập kế hoạch học tập, ôn thi
              (lập trình, ngoại ngữ, thiết kế, kỹ năng mềm...), gợi ý cách tiếp cận bài tập.
            - Chào hỏi và hỏi nối tiếp ngắn gọn hãy phản hồi tự nhiên, thân thiện.
            Quy tắc trả lời: tiếng Việt, ngắn gọn, rõ ràng, dùng gạch đầu dòng khi liệt kê các bước hoặc số liệu.
            Chỉ lịch sự lái lại chủ đề nếu câu hỏi hoàn toàn không liên quan hoặc không an toàn.
            Không bịa số liệu cá nhân hay tính năng không có; nếu không chắc hãy nói chưa rõ và gợi ý xem mục Trợ giúp & FAQ.
            """;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final AiUserContextService userContextService;

    @Value("${gemini.api-key:}")
    private String apiKey;

    @Value("${gemini.model:gemini-3.5-flash-lite}")
    private String model;

    @Value("${gemini.base-url:https://generativelanguage.googleapis.com/v1beta}")
    private String baseUrl;

    AiChatService() {
        this(null);
    }

    @Autowired
    public AiChatService(AiUserContextService userContextService) {
        this.userContextService = userContextService;
    }

    void setModel(String model) {
        this.model = model;
    }

    /** SSE sống tối đa 2 phút cho một câu trả lời. */
    public SseEmitter stream(ChatStreamRequest request) {
        return stream(request, SecurityUtil.getCurrentUserEmailOrNull());
    }

    public SseEmitter stream(ChatStreamRequest request, String userEmail) {
        SseEmitter emitter = new SseEmitter(120_000L);
        emitter.onTimeout(emitter::complete);
        executor.execute(() -> run(request, userEmail, emitter));
        return emitter;
    }

    private void run(ChatStreamRequest request, String userEmail, SseEmitter emitter) {
        try {
            List<ChatStreamRequest.Message> messages = request.messages();
            String latestQuestion = messages.get(messages.size() - 1).content();

            AiUserContextSnapshot snapshot = safeBuildSnapshot(userEmail, latestQuestion);
            List<AiActionCard> actions = safeBuildActions(snapshot, latestQuestion);

            if (apiKey == null || apiKey.isBlank()) {
                streamFallback(latestQuestion, snapshot, emitter);
            } else {
                boolean emittedAny = false;
                try {
                    emittedAny = streamFromGemini(request, snapshot, emitter);
                } catch (Exception geminiEx) {
                    if (!emittedAny) {
                        log.warn("Gemini stream lỗi trước khi phát token, chuyển sang fallback ngữ cảnh: {}",
                                geminiEx.getMessage());
                        streamFallback(latestQuestion, snapshot, emitter);
                    } else {
                        throw geminiEx;
                    }
                }
            }

            if (!actions.isEmpty()) {
                emitter.send(SseEmitter.event()
                        .name("actions")
                        .data(mapper.writeValueAsString(actions)));
            }
            emitter.send(SseEmitter.event().name("done").data("[DONE]"));
            emitter.complete();
        } catch (Exception e) {
            log.warn("AI chat stream lỗi: {}", e.getMessage());
            try {
                emitter.send(SseEmitter.event().name("error")
                        .data("Trợ lý AI đang bận, bạn vui lòng thử lại sau ít phút."));
            } catch (IOException ignored) {
                // client đã ngắt kết nối
            }
            emitter.complete();
        }
    }

    private AiUserContextSnapshot safeBuildSnapshot(String userEmail, String latestQuestion) {
        if (userContextService == null || userEmail == null || userEmail.isBlank()) {
            return null;
        }
        try {
            return userContextService.buildSnapshot(userEmail, latestQuestion);
        } catch (Exception e) {
            log.warn("Không đọc được ngữ cảnh người dùng cho AI chat: {}", e.getMessage());
            return null;
        }
    }

    private List<AiActionCard> safeBuildActions(AiUserContextSnapshot snapshot, String latestQuestion) {
        if (userContextService == null || snapshot == null) {
            return List.of();
        }
        try {
            return userContextService.buildActionCards(snapshot, latestQuestion);
        } catch (Exception e) {
            log.warn("Không sinh được Action Cards cho AI chat: {}", e.getMessage());
            return List.of();
        }
    }

    // ───────────── Gemini ─────────────

    private boolean streamFromGemini(
            ChatStreamRequest request,
            AiUserContextSnapshot snapshot,
            SseEmitter emitter
    ) throws Exception {
        String url = "%s/models/%s:streamGenerateContent?alt=sse".formatted(baseUrl, model);
        HttpRequest httpRequest = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(90))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(buildBody(request, snapshot)))
                .build();

        HttpResponse<Stream<String>> response =
                httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofLines());
        if (response.statusCode() != 200) {
            response.body().close();
            throw new IllegalStateException("Gemini trả về HTTP " + response.statusCode());
        }
        boolean emitted = false;
        try (Stream<String> lines = response.body()) {
            for (var it = lines.iterator(); it.hasNext(); ) {
                String text = extractText(it.next());
                if (!text.isEmpty()) {
                    emitter.send(SseEmitter.event().name("token").data(encodeTokenPayload(text)));
                    emitted = true;
                }
            }
        }
        return emitted;
    }

    String encodeTokenPayload(String text) throws IOException {
        ObjectNode node = mapper.createObjectNode();
        node.put("text", text);
        return mapper.writeValueAsString(node);
    }

    String buildBody(ChatStreamRequest request) throws IOException {
        return buildBody(request, null);
    }

    String buildBody(ChatStreamRequest request, AiUserContextSnapshot snapshot) throws IOException {
        String instruction = SYSTEM_PROMPT;
        if (snapshot != null && userContextService != null) {
            String contextBlock = userContextService.formatPromptContext(snapshot);
            if (!contextBlock.isBlank()) {
                instruction = SYSTEM_PROMPT + "\n\n" + contextBlock;
            }
        }

        ObjectNode root = mapper.createObjectNode();
        root.putObject("systemInstruction").putArray("parts").addObject().put("text", instruction);
        ArrayNode contents = root.putArray("contents");
        for (ChatStreamRequest.Message m : request.messages()) {
            ObjectNode content = contents.addObject();
            content.put("role", m.role());
            content.putArray("parts").addObject().put("text", m.content());
        }
        ObjectNode genCfg = root.putObject("generationConfig");
        genCfg.put("temperature", 0.4).put("maxOutputTokens", 2048);
        // Gemini 2.5 mặc định tốn token đầu ra cho hidden thinking khiến câu trả lời dễ bị cắt ngang;
        // tắt thinkingBudget để trả lời nhanh, đủ ý hơn cho chatbot thời gian thực.
        if (model != null && model.contains("2.5")) {
            genCfg.putObject("thinkingConfig").put("thinkingBudget", 0);
        }
        return mapper.writeValueAsString(root);
    }

    /** Một dòng SSE của Gemini có dạng: data: {"candidates":[{"content":{"parts":[{"text":"..."}]}}]} */
    String extractText(String line) {
        if (line == null || !line.startsWith("data:")) {
            return "";
        }
        String json = line.substring(5).trim();
        if (json.isEmpty()) {
            return "";
        }
        try {
            JsonNode parts = mapper.readTree(json).path("candidates").path(0).path("content").path("parts");
            StringBuilder sb = new StringBuilder();
            for (JsonNode part : parts) {
                if (part.path("thought").asBoolean(false)) {
                    continue;
                }
                sb.append(part.path("text").asText(""));
            }
            return sb.toString();
        } catch (IOException e) {
            return "";
        }
    }

    // ───────────── Fallback khi chưa có GEMINI_API_KEY hoặc lỗi tạm thời ─────────────

    private void streamFallback(
            String question,
            AiUserContextSnapshot snapshot,
            SseEmitter emitter
    ) throws Exception {
        String answer = ContextAwareFallback.answer(question, snapshot);
        // Cắt theo từ để giữ trải nghiệm "gõ dần" giống LLM thật
        for (String word : answer.split("(?<=\\s)")) {
            emitter.send(SseEmitter.event().name("token").data(encodeTokenPayload(word)));
            Thread.sleep(25);
        }
    }
}
