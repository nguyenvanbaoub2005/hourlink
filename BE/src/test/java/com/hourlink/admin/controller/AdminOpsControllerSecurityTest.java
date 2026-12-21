package com.hourlink.admin.controller;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class AdminOpsControllerSecurityTest {

    @Test
    void auditLogsControllerRequiresAdminAuthority() {
        PreAuthorize annotation = AdminAuditController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(annotation);
        assertEquals("hasAuthority('ROLE_ADMIN')", annotation.value());
    }

    @Test
    void broadcastsControllerRequiresAdminAuthority() {
        PreAuthorize annotation = AdminBroadcastController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(annotation);
        assertEquals("hasAuthority('ROLE_ADMIN')", annotation.value());
    }
}
