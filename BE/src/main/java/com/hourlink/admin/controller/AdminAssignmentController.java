package com.hourlink.admin.controller;

import com.hourlink.admin.dto.response.AdminAssignmentDetailResponse;
import com.hourlink.admin.dto.response.AdminAssignmentOverviewResponse;
import com.hourlink.admin.dto.response.AdminAssignmentResponse;
import com.hourlink.admin.service.AdminAssignmentService;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.enums.AssignmentType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/admin/assignments")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class AdminAssignmentController {

    private final AdminAssignmentService adminAssignmentService;

    @GetMapping("/overview")
    public ResponseEntity<AdminAssignmentOverviewResponse> getOverview() {
        return ResponseEntity.ok(adminAssignmentService.getOverview());
    }

    @GetMapping
    public ResponseEntity<Page<AdminAssignmentResponse>> getAssignments(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) AssignmentStatus status,
            @RequestParam(required = false) AssignmentType type,
            @RequestParam(required = false) Boolean overdueOnly,
            @RequestParam(required = false) Boolean pendingOver7DaysOnly,
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(adminAssignmentService.getAssignments(
                search, status, type, overdueOnly, pendingOver7DaysOnly, pageable
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminAssignmentDetailResponse> getAssignmentDetail(@PathVariable UUID id) {
        return ResponseEntity.ok(adminAssignmentService.getAssignmentDetail(id));
    }
}
