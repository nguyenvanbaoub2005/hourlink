package com.hourlink.aichat.dto;

import java.util.Map;

/**
 * Thẻ hành động bấm được gửi kèm câu trả lời của Trợ lý AI qua SSE event {@code actions}.
 * {@code route} luôn là đường dẫn Expo Router hợp lệ bắt đầu bằng {@code /}.
 */
public record AiActionCard(
        String type,
        String label,
        String subtitle,
        String route,
        Map<String, String> params
) {
    public AiActionCard(String type, String label, String subtitle, String route) {
        this(type, label, subtitle, route, null);
    }
}
