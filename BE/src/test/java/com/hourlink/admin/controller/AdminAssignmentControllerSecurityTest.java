package com.hourlink.admin.controller;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class AdminAssignmentControllerSecurityTest {

    @Test
    void assignmentsEndpointRequiresAdminAuthority() {
        PreAuthorize annotation = AdminAssignmentController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(annotation);
        assertEquals("hasAuthority('ROLE_ADMIN')", annotation.value());
    }
}
