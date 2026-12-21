package com.hourlink.admin.service;

import com.hourlink.admin.dto.response.AdminAuditLogResponse;
import com.hourlink.admin.dto.response.AdminAuditStatsResponse;
import com.hourlink.admin.dto.response.AdminAuditStatsResponse.AdminActorOption;
import com.hourlink.admin.entity.AdminActionLog;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.admin.repository.AdminActionLogRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * AdminAuditService — Ghi và truy vấn nhật ký kiểm toán hợp nhất cho mọi thao tác quản trị.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminAuditService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_PAGE_SIZE = 100;
    private static final String DEFAULT_ADMIN_NAME = "Quản trị viên";

    private final AdminActionLogRepository auditLogRepository;
    private final UserRepository userRepository;

    @Transactional
    public void record(
            String adminEmail,
            String actionType,
            AdminAuditTargetType targetType,
            UUID targetId,
            String targetLabel,
            String summary,
            String details) {
        String resolvedEmail = (adminEmail != null && !adminEmail.isBlank())
                ? adminEmail.trim()
                : SecurityUtil.getCurrentUserEmailOrNull();

        User admin = resolvedEmail != null
                ? userRepository.findByEmail(resolvedEmail).orElse(null)
                : null;

        String finalEmail = truncate(
                resolvedEmail != null ? resolvedEmail : (admin != null ? admin.getEmail() : ""),
                255);
        String finalName = truncate(
                (admin != null && admin.getFullName() != null && !admin.getFullName().isBlank())
                        ? admin.getFullName().trim()
                        : DEFAULT_ADMIN_NAME,
                150);
        String finalAction = truncate(
                (actionType != null && !actionType.isBlank())
                        ? actionType.trim().toUpperCase(Locale.ROOT)
                        : "UNKNOWN",
                64);
        AdminAuditTargetType finalTargetType = targetType != null ? targetType : AdminAuditTargetType.SYSTEM;
        String finalLabel = targetLabel != null ? truncate(targetLabel.trim(), 255) : null;
        String finalSummary = truncate(
                (summary != null && !summary.isBlank()) ? summary.trim() : finalAction,
                500);
        String finalDetails = (details != null && !details.isBlank()) ? details.trim() : null;

        AdminActionLog entry = AdminActionLog.builder()
                .admin(admin)
                .adminEmail(finalEmail)
                .adminName(finalName)
                .actionType(finalAction)
                .targetType(finalTargetType)
                .targetId(targetId)
                .targetLabel(finalLabel)
                .summary(finalSummary)
                .details(finalDetails)
                .build();

        auditLogRepository.save(entry);
        log.debug("Audit logged [{}] by {} on {}:{}", finalAction, finalEmail, finalTargetType, targetId);
    }

    public Page<AdminAuditLogResponse> getLogs(
            String search,
            String adminEmail,
            String actionType,
            AdminAuditTargetType targetType,
            LocalDate dateFrom,
            LocalDate dateTo,
            Pageable pageable) {
        if (dateFrom != null && dateTo != null && dateFrom.isAfter(dateTo)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Ngày bắt đầu không thể sau ngày kết thúc");
        }

        Specification<AdminActionLog> spec = Specification.where(null);
        if (search != null && !search.isBlank()) {
            String keyword = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("summary")), keyword),
                    cb.like(cb.lower(root.get("targetLabel")), keyword),
                    cb.like(cb.lower(root.get("details")), keyword),
                    cb.like(cb.lower(root.get("adminName")), keyword),
                    cb.like(cb.lower(root.get("adminEmail")), keyword),
                    cb.like(cb.lower(root.get("actionType")), keyword)));
        }
        if (adminEmail != null && !adminEmail.isBlank()) {
            String normalized = adminEmail.trim().toLowerCase(Locale.ROOT);
            spec = spec.and((root, query, cb) -> cb.equal(cb.lower(root.get("adminEmail")), normalized));
        }
        if (actionType != null && !actionType.isBlank()) {
            String normalized = actionType.trim().toUpperCase(Locale.ROOT);
            spec = spec.and((root, query, cb) -> cb.equal(cb.upper(root.get("actionType")), normalized));
        }
        if (targetType != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("targetType"), targetType));
        }
        if (dateFrom != null) {
            Instant from = dateFrom.atStartOfDay(BUSINESS_ZONE).toInstant();
            spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("createdAt"), from));
        }
        if (dateTo != null) {
            Instant toExclusive = dateTo.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant();
            spec = spec.and((root, query, cb) -> cb.lessThan(root.get("createdAt"), toExclusive));
        }

        return auditLogRepository.findAll(spec, sanitizePageable(pageable)).map(this::toResponse);
    }

    public AdminAuditStatsResponse getStats() {
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        Instant startOfToday = today.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant startOf7Days = today.minusDays(6).atStartOfDay(BUSINESS_ZONE).toInstant();

        long totalLogs = auditLogRepository.count();
        long todayLogs = auditLogRepository.countByCreatedAtGreaterThanEqual(startOfToday);
        long last7DaysLogs = auditLogRepository.countByCreatedAtGreaterThanEqual(startOf7Days);
        List<String> actionTypes = auditLogRepository.findDistinctActionTypes();

        Map<String, String> adminMap = new LinkedHashMap<>();
        List<Object[]> rawAdmins = auditLogRepository.findDistinctAdmins();
        if (rawAdmins != null) {
            for (Object[] row : rawAdmins) {
                if (row == null || row.length < 2 || row[0] == null) continue;
                String email = String.valueOf(row[0]).trim();
                if (email.isEmpty()) continue;
                String name = row[1] != null && !String.valueOf(row[1]).isBlank()
                        ? String.valueOf(row[1]).trim()
                        : DEFAULT_ADMIN_NAME;
                adminMap.putIfAbsent(email, name);
            }
        }
        List<AdminActorOption> admins = new ArrayList<>();
        adminMap.forEach((email, name) -> admins.add(new AdminActorOption(email, name)));

        return new AdminAuditStatsResponse(
                totalLogs,
                todayLogs,
                last7DaysLogs,
                admins.size(),
                actionTypes != null ? actionTypes : List.of(),
                admins);
    }

    private Pageable sanitizePageable(Pageable pageable) {
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.min(Math.max(1, pageable.getPageSize()), MAX_PAGE_SIZE);
        Sort sort = pageable.getSort().isSorted()
                && pageable.getSort().getOrderFor("createdAt") != null
                ? Sort.by(pageable.getSort().getOrderFor("createdAt").getDirection(), "createdAt")
                : Sort.by(Sort.Direction.DESC, "createdAt");
        return PageRequest.of(page, size, sort);
    }

    private AdminAuditLogResponse toResponse(AdminActionLog logEntry) {
        return new AdminAuditLogResponse(
                logEntry.getId(),
                logEntry.getAdmin() != null ? logEntry.getAdmin().getId() : null,
                logEntry.getAdminEmail(),
                logEntry.getAdminName(),
                logEntry.getActionType(),
                logEntry.getTargetType(),
                logEntry.getTargetId(),
                logEntry.getTargetLabel(),
                logEntry.getSummary(),
                logEntry.getDetails(),
                logEntry.getCreatedAt());
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
