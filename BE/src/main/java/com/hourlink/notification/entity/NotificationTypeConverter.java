package com.hourlink.notification.entity;

import com.hourlink.notification.enums.NotificationType;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import lombok.extern.slf4j.Slf4j;

/**
 * Chuyển đổi an toàn cột {@code notification.type} sang {@link NotificationType}.
 * Tránh lỗi HTTP 500 khi trong DB còn dữ liệu cũ có giá trị rỗng ({@code ""})
 * hoặc enum đã bị đổi tên (do trước đây cột dùng kiểu MySQL {@code ENUM}).
 */
@Slf4j
@Converter
public class NotificationTypeConverter implements AttributeConverter<NotificationType, String> {

    @Override
    public String convertToDatabaseColumn(NotificationType attribute) {
        return attribute != null ? attribute.name() : null;
    }

    @Override
    public NotificationType convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            log.warn("Phát hiện bản ghi notification có type rỗng/null trong DB");
            return null;
        }
        try {
            return NotificationType.valueOf(dbData.trim());
        } catch (IllegalArgumentException ex) {
            log.warn("Phát hiện notification.type không hợp lệ trong DB: '{}'", dbData);
            return null;
        }
    }
}
