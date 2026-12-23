package com.hourlink.admin.controller;

import com.hourlink.admin.dto.response.AdminAuditLogResponse;
import com.hourlink.admin.dto.response.AdminAuditStatsResponse;
import com.hourlink.admin.enums.AdminAuditTargetType;
import com.hourlink.admin.service.AdminAuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/admin/audit-logs")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminAuditController {

    private final AdminAuditService adminAuditService;

    @GetMapping
    public ResponseEntity<Page<AdminAuditLogResponse>> getLogs(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String adminEmail,
            @RequestParam(required = false) String actionType,
            @RequestParam(required = false) AdminAuditTargetType targetType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(adminAuditService.getLogs(
                search, adminEmail, actionType, targetType, dateFrom, dateTo, pageable));
    }

    @GetMapping("/stats")
    public ResponseEntity<AdminAuditStatsResponse> getStats() {
        return ResponseEntity.ok(adminAuditService.getStats());
    }
}
