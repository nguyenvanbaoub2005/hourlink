package com.hourlink.aichat.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hourlink.aichat.dto.AiUserContextSnapshot;
import com.hourlink.aichat.dto.ChatStreamRequest;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AiChatServiceTest {

    private final AiChatService service = new AiChatService();
    private final ObjectMapper mapper = new ObjectMapper();
    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    void extractText_readsTextFromGeminiSseLine() {
        String line = "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Xin chào\"},{\"text\":\" bạn\"}]}}]}";
        assertEquals("Xin chào bạn", service.extractText(line));
    }

    @Test
    void extractText_ignoresNonDataAndMalformedLines() {
        assertEquals("", service.extractText(null));
        assertEquals("", service.extractText(""));
        assertEquals("", service.extractText(": keep-alive"));
        assertEquals("", service.extractText("data:"));
        assertEquals("", service.extractText("data: {not json"));
        assertEquals("", service.extractText("data: {\"candidates\":[]}"));
    }

    @Test
    void buildBody_includesSystemPromptAndConversationRoles() throws Exception {
        ChatStreamRequest request = new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("user", "Time Credit là gì?"),
                new ChatStreamRequest.Message("model", "Là giờ tín dụng."),
                new ChatStreamRequest.Message("user", "Kiếm bằng cách nào?")));

        JsonNode body = mapper.readTree(service.buildBody(request));

        assertTrue(body.at("/systemInstruction/parts/0/text").asText().contains("HourLink"));
        assertEquals(3, body.get("contents").size());
        assertEquals("user", body.at("/contents/0/role").asText());
        assertEquals("model", body.at("/contents/1/role").asText());
        assertEquals("Kiếm bằng cách nào?", body.at("/contents/2/parts/0/text").asText());
        assertTrue(body.at("/generationConfig/maxOutputTokens").asInt() > 0);
    }

    @Test
    void buildBody_escapesSpecialCharactersSafely() throws Exception {
        String tricky = "Dấu \"ngoặc\" và \\ xuống\ndòng";
        ChatStreamRequest request = new ChatStreamRequest(List.of(new ChatStreamRequest.Message("user", tricky)));

        JsonNode body = mapper.readTree(service.buildBody(request));

        assertEquals(tricky, body.at("/contents/0/parts/0/text").asText());
    }

    @Test
    void request_validation_rejectsInvalidRoleEmptyListAndBlankContent() {
        assertTrue(validator.validate(new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("user", "ok")))).isEmpty());

        assertFalse(validator.validate(new ChatStreamRequest(List.of())).isEmpty());
        assertFalse(validator.validate(new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("system", "hack")))).isEmpty());
        assertFalse(validator.validate(new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("user", "  ")))).isEmpty());
    }

    @Test
    void buildBody_withUserContextSnapshot_injectsContextIntoSystemInstruction() throws Exception {
        AiUserContextService contextService = Mockito.mock(AiUserContextService.class);
        AiUserContextSnapshot snapshot = new AiUserContextSnapshot(
                UUID.randomUUID(), "Nguyễn Văn A", "Hà Nội", 4.9, 10,
                5.5, 1.0, 12.0, 5.5, 3,
                List.of(), List.of(), List.of(), 0, 0, null, List.of());
        Mockito.when(contextService.formatPromptContext(snapshot))
                .thenReturn("[DỮ LIỆU THẬT CỦA NGƯỜI DÙNG HIỆN TẠI]\n- Ví Time Credit: Khả dụng 5.5 TC");

        AiChatService contextualService = new AiChatService(contextService);
        ChatStreamRequest request = new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("user", "Tôi còn bao nhiêu TC?")));

        JsonNode body = mapper.readTree(contextualService.buildBody(request, snapshot));
        String systemText = body.at("/systemInstruction/parts/0/text").asText();

        assertTrue(systemText.contains("Trợ lý HourLink"));
        assertTrue(systemText.contains("Khả dụng 5.5 TC"));
        assertEquals(2048, body.at("/generationConfig/maxOutputTokens").asInt());
    }

    @Test
    void buildBody_setsThinkingBudgetZeroForGemini25Models() throws Exception {
        ChatStreamRequest request = new ChatStreamRequest(List.of(
                new ChatStreamRequest.Message("user", "Xin chào")));

        AiChatService gemini25 = new AiChatService();
        gemini25.setModel("gemini-2.5-flash");
        JsonNode body25 = mapper.readTree(gemini25.buildBody(request, null));
        assertEquals(0, body25.at("/generationConfig/thinkingConfig/thinkingBudget").asInt());

        AiChatService geminiOther = new AiChatService();
        geminiOther.setModel("gemini-2.0-flash");
        JsonNode bodyOther = mapper.readTree(geminiOther.buildBody(request, null));
        assertTrue(bodyOther.at("/generationConfig/thinkingConfig").isMissingNode());
    }

    @Test
    void extractText_skipsGeminiThinkingParts() {
        String line = "data: {\"candidates\":[{\"content\":{\"parts\":["
                + "{\"text\":\"internal reasoning\",\"thought\":true},"
                + "{\"text\":\"Câu trả lời chính\"}]}}]}";
        assertEquals("Câu trả lời chính", service.extractText(line));
    }

    @Test
    void encodeTokenPayload_preservesLeadingSpacesAndNewlines() throws Exception {
        JsonNode leadSpace = mapper.readTree(service.encodeTokenPayload(" Văn"));
        assertEquals(" Văn", leadSpace.get("text").asText());

        JsonNode singleSpace = mapper.readTree(service.encodeTokenPayload(" "));
        assertEquals(" ", singleSpace.get("text").asText());

        JsonNode multiline = mapper.readTree(service.encodeTokenPayload("dòng 1\ndòng 2"));
        assertEquals("dòng 1\ndòng 2", multiline.get("text").asText());
    }
}
