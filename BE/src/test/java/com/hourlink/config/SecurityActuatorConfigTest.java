package com.hourlink.config;

import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SecurityActuatorConfigTest {

    @Test
    void exposesOnlyHealthAndInfoActuatorEndpointsPublicly() throws Exception {
        Field field = SecurityConfig.class.getDeclaredField("PUBLIC_URLS");
        field.setAccessible(true);
        List<String> publicUrls = Arrays.asList((String[]) field.get(null));

        assertTrue(publicUrls.contains("/actuator/health"));
        assertTrue(publicUrls.contains("/actuator/health/**"));
        assertTrue(publicUrls.contains("/actuator/info"));

        assertFalse(publicUrls.contains("/actuator/**"));
        assertFalse(publicUrls.contains("/actuator/env"));
        assertFalse(publicUrls.contains("/actuator/beans"));
        assertFalse(publicUrls.contains("/actuator/heapdump"));
    }
}
