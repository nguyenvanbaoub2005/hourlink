package com.hourlink.admin.controller;

import com.hourlink.admin.dto.request.AdminBroadcastRequest;
import com.hourlink.admin.dto.response.AdminBroadcastOverviewResponse;
import com.hourlink.admin.dto.response.AdminBroadcastResponse;
import com.hourlink.admin.enums.BroadcastAudience;
import com.hourlink.admin.service.AdminBroadcastService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin/broadcasts")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminBroadcastController {

    private final AdminBroadcastService adminBroadcastService;

    @GetMapping("/overview")
    public ResponseEntity<AdminBroadcastOverviewResponse> getOverview() {
        return ResponseEntity.ok(adminBroadcastService.getOverview());
    }

    @GetMapping
    public ResponseEntity<Page<AdminBroadcastResponse>> getHistory(
            @RequestParam(required = false) BroadcastAudience audience,
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(adminBroadcastService.getHistory(audience, pageable));
    }

    @PostMapping
    public ResponseEntity<AdminBroadcastResponse> sendBroadcast(
            @Valid @RequestBody AdminBroadcastRequest request,
            Authentication authentication) {
        String adminEmail = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(adminBroadcastService.sendBroadcast(request, adminEmail));
    }
}
