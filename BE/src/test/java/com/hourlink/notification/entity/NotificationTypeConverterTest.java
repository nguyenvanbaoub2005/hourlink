package com.hourlink.notification.entity;

import com.hourlink.notification.enums.NotificationType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class NotificationTypeConverterTest {

    private final NotificationTypeConverter converter = new NotificationTypeConverter();

    @Test
    void convertsValidEnumRoundTrip() {
        assertEquals("ASSIGNMENT_ASSIGNED", converter.convertToDatabaseColumn(NotificationType.ASSIGNMENT_ASSIGNED));
        assertEquals(NotificationType.ASSIGNMENT_ASSIGNED, converter.convertToEntityAttribute("ASSIGNMENT_ASSIGNED"));
        assertEquals(NotificationType.NEW_MESSAGE, converter.convertToEntityAttribute(" NEW_MESSAGE "));
    }

    @Test
    void returnsNullInsteadOfThrowingForBlankOrUnknownDbValue() {
        assertNull(converter.convertToEntityAttribute(""));
        assertNull(converter.convertToEntityAttribute("   "));
        assertNull(converter.convertToEntityAttribute(null));
        assertNull(converter.convertToEntityAttribute("LEGACY_REMOVED_TYPE"));
    }
}
