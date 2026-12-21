package com.hourlink.admin.service;

import com.hourlink.admin.dto.response.AdminAuditStatsResponse;
import com.hourlink.admin.entity.AdminActionLog;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.admin.repository.AdminActionLogRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminAuditServiceTest {

    @Mock AdminActionLogRepository auditLogRepository;
    @Mock UserRepository userRepository;
    @InjectMocks AdminAuditService service;

    @Test
    void record_persistsResolvedAdminAndTruncatesLongFields() {
        UUID targetId = UUID.randomUUID();
        User admin = User.builder().fullName("Admin Chính").email("admin@hourlink.vn").build();
        admin.setId(UUID.randomUUID());
        when(userRepository.findByEmail("admin@hourlink.vn")).thenReturn(Optional.of(admin));
        when(auditLogRepository.save(any(AdminActionLog.class))).thenAnswer(inv -> inv.getArgument(0));

        String longSummary = "S".repeat(620);
        String longLabel = "L".repeat(300);

        service.record(
                "admin@hourlink.vn",
                "user_lock",
                AdminAuditTargetType.USER,
                targetId,
                longLabel,
                longSummary,
                "Vi phạm quy định");

        ArgumentCaptor<AdminActionLog> captor = ArgumentCaptor.forClass(AdminActionLog.class);
        verify(auditLogRepository).save(captor.capture());
        AdminActionLog saved = captor.getValue();

        assertEquals(admin, saved.getAdmin());
        assertEquals("admin@hourlink.vn", saved.getAdminEmail());
        assertEquals("Admin Chính", saved.getAdminName());
        assertEquals("USER_LOCK", saved.getActionType());
        assertEquals(AdminAuditTargetType.USER, saved.getTargetType());
        assertEquals(targetId, saved.getTargetId());
        assertEquals(255, saved.getTargetLabel().length());
        assertEquals(500, saved.getSummary().length());
        assertEquals("Vi phạm quy định", saved.getDetails());
    }

    @Test
    void getLogs_rejectsInvalidDateRange() {
        assertThrows(AppException.class, () -> service.getLogs(
                null, null, null, null,
                LocalDate.of(2026, 12, 22),
                LocalDate.of(2026, 12, 20),
                PageRequest.of(0, 20)));
    }

    @Test
    void getStats_aggregatesCountsAndDeduplicatesAdmins() {
        when(auditLogRepository.count()).thenReturn(42L);
        when(auditLogRepository.countByCreatedAtGreaterThanEqual(any(Instant.class)))
                .thenReturn(5L, 18L);
        when(auditLogRepository.findDistinctActionTypes())
                .thenReturn(List.of("BROADCAST_SEND", "USER_LOCK", "WALLET_ADJUSTMENT"));
        when(auditLogRepository.findDistinctAdmins()).thenReturn(List.of(
                new Object[]{"admin1@hourlink.vn", "Admin Một"},
                new Object[]{"admin1@hourlink.vn", "Admin Một (trùng)"},
                new Object[]{"admin2@hourlink.vn", ""}));

        AdminAuditStatsResponse stats = service.getStats();

        assertEquals(42L, stats.totalLogs());
        assertEquals(5L, stats.todayLogs());
        assertEquals(18L, stats.last7DaysLogs());
        assertEquals(2L, stats.uniqueAdminsCount());
        assertEquals(3, stats.actionTypes().size());
        assertEquals("Admin Một", stats.admins().get(0).name());
        assertEquals("Quản trị viên", stats.admins().get(1).name());
        assertTrue(stats.actionTypes().contains("BROADCAST_SEND"));
    }
}
