package com.hourlink.assignment.controller;

import com.hourlink.assignment.dto.request.*;
import com.hourlink.assignment.dto.response.*;
import com.hourlink.assignment.service.AssignmentAiCopilotService;
import com.hourlink.assignment.service.AssignmentAnalyticsService;
import com.hourlink.assignment.service.AssignmentService;
import com.hourlink.common.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@Tag(name = "Assignments & Grading", description = "Giao bài tập, nộp bài đính kèm, chấm điểm thang 10 & barem tùy chọn")
@RestController
@RequestMapping("/assignments")
@RequiredArgsConstructor
public class AssignmentController {

    private final AssignmentService assignmentService;
    private final AssignmentAiCopilotService assignmentAiCopilotService;
    private final AssignmentAnalyticsService assignmentAnalyticsService;

    @Operation(summary = "Lấy 8 bộ mẫu barem điểm và đề bài gợi ý theo danh mục kỹ năng")
    @GetMapping("/templates")
    public ApiResponse<List<BaremTemplateResponse>> getTemplates(
            @RequestParam(required = false) String categoryName,
            @RequestParam(required = false) String skillTitle) {
        return ApiResponse.success(assignmentService.getTemplates(categoryName, skillTitle));
    }

    @Operation(summary = "Mentor giao bài tập mới cho một lịch hẹn")
    @PostMapping("/appointment/{appointmentId}")
    public ApiResponse<AssignmentDetailResponse> createAssignment(
            @PathVariable UUID appointmentId,
            @Valid @RequestBody CreateAssignmentRequest request) {
        return ApiResponse.success("Đã giao bài tập thành công",
                assignmentService.createAssignment(appointmentId, request));
    }

    @Operation(summary = "Lấy danh sách bài tập và tóm tắt tiến độ của một lịch hẹn")
    @GetMapping("/appointment/{appointmentId}")
    public ApiResponse<AppointmentAssignmentsSummaryResponse> getByAppointment(
            @PathVariable UUID appointmentId) {
        return ApiResponse.success(assignmentService.getByAppointment(appointmentId));
    }

    @Operation(summary = "Upload tệp đính kèm cho đề bài hoặc bài nộp (Ảnh/Tài liệu ≤ 10MB; Video/Âm thanh ≤ 50MB)")
    @PostMapping(value = "/appointment/{appointmentId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<AttachmentDto> uploadAttachment(
            @PathVariable UUID appointmentId,
            @RequestParam("file") MultipartFile file) {
        return ApiResponse.success("Đã tải tệp lên thành công",
                assignmentService.uploadAttachment(appointmentId, file));
    }

    @Operation(summary = "Lấy danh sách bài tập của tôi theo vai trò (LEARNER/MENTOR) và tab trạng thái")
    @GetMapping("/my")
    public ApiResponse<List<AssignmentResponse>> getMyAssignments(
            @RequestParam(defaultValue = "LEARNER") String role,
            @RequestParam(defaultValue = "ALL") String tab) {
        return ApiResponse.success(assignmentService.getMyAssignments(role, tab));
    }

    @Operation(summary = "Đếm nhanh số bài cần làm / chờ chấm để hiển thị badge")
    @GetMapping("/my/summary")
    public ApiResponse<AssignmentDashboardSummaryResponse> getDashboardSummary() {
        return ApiResponse.success(assignmentService.getDashboardSummary());
    }

    @Operation(summary = "Thống kê tiến bộ học tập & hồ sơ thành tích theo vai trò (LEARNER/MENTOR)")
    @GetMapping("/my/analytics")
    public ApiResponse<AssignmentAnalyticsResponse> getMyAnalytics(
            @RequestParam(defaultValue = "LEARNER") String role) {
        return ApiResponse.success(assignmentAnalyticsService.getMyAnalytics(role));
    }

    @Operation(summary = "Xem chi tiết một bài tập kèm barem và lịch sử các lần nộp")
    @GetMapping("/{assignmentId}")
    public ApiResponse<AssignmentDetailResponse> getAssignmentDetail(@PathVariable UUID assignmentId) {
        return ApiResponse.success(assignmentService.getAssignmentDetail(assignmentId));
    }

    @Operation(summary = "Mentor sửa đề bài / barem (chỉ khi học viên chưa nộp bài nào)")
    @PutMapping("/{assignmentId}")
    public ApiResponse<AssignmentDetailResponse> updateAssignment(
            @PathVariable UUID assignmentId,
            @Valid @RequestBody CreateAssignmentRequest request) {
        return ApiResponse.success("Đã cập nhật bài tập",
                assignmentService.updateAssignment(assignmentId, request));
    }

    @Operation(summary = "Mentor gia hạn hạn nộp bài")
    @PatchMapping("/{assignmentId}/deadline")
    public ApiResponse<AssignmentDetailResponse> updateDeadline(
            @PathVariable UUID assignmentId,
            @Valid @RequestBody UpdateDeadlineRequest request) {
        return ApiResponse.success("Đã cập nhật hạn nộp bài tập",
                assignmentService.updateDeadline(assignmentId, request));
    }

    @Operation(summary = "Mentor cấp thêm 1 lượt nộp khi bài đã hết lượt")
    @PatchMapping("/{assignmentId}/grant-attempt")
    public ApiResponse<AssignmentDetailResponse> grantExtraAttempt(@PathVariable UUID assignmentId) {
        return ApiResponse.success("Đã cấp thêm 1 lượt nộp bài",
                assignmentService.grantExtraAttempt(assignmentId));
    }

    @Operation(summary = "Mentor xóa mềm bài tập (chỉ khi chưa có bài nộp)")
    @DeleteMapping("/{assignmentId}")
    public ApiResponse<Void> deleteAssignment(@PathVariable UUID assignmentId) {
        assignmentService.deleteAssignment(assignmentId);
        return ApiResponse.success("Đã xóa bài tập", null);
    }

    @Operation(summary = "Học viên nộp bài tập (hoặc nộp lại)")
    @PostMapping("/{assignmentId}/submit")
    public ApiResponse<AssignmentDetailResponse> submitAssignment(
            @PathVariable UUID assignmentId,
            @Valid @RequestBody SubmitAssignmentRequest request) {
        return ApiResponse.success("Đã nộp bài tập thành công",
                assignmentService.submitAssignment(assignmentId, request));
    }

    @Operation(summary = "AI Co-pilot: Gợi ý đề bài tập và barem chấm điểm theo kỹ năng & độ khó")
    @PostMapping("/ai/generate")
    public ApiResponse<AiGeneratedAssignmentResponse> generateWithAi(
            @Valid @RequestBody AiGenerateAssignmentRequest request) {
        return ApiResponse.success("Đã tạo gợi ý bài tập",
                assignmentAiCopilotService.generateAssignmentDraft(request));
    }

    @Operation(summary = "AI Co-pilot: Phân tích bài nộp và gợi ý điểm số + nhận xét nháp cho mentor")
    @PostMapping("/{assignmentId}/submissions/{submissionId}/ai-suggest-grade")
    public ApiResponse<AiGradeSuggestionResponse> suggestGradeWithAi(
            @PathVariable UUID assignmentId,
            @PathVariable UUID submissionId) {
        return ApiResponse.success("Đã tạo gợi ý chấm điểm",
                assignmentAiCopilotService.suggestGrade(assignmentId, submissionId));
    }

    @Operation(summary = "Mentor chấm điểm (hoặc sửa điểm trong vòng 24 giờ)")
    @PostMapping("/{assignmentId}/submissions/{submissionId}/grade")
    public ApiResponse<AssignmentDetailResponse> gradeSubmission(
            @PathVariable UUID assignmentId,
            @PathVariable UUID submissionId,
            @Valid @RequestBody GradeSubmissionRequest request) {
        return ApiResponse.success("Đã lưu kết quả chấm điểm",
                assignmentService.gradeSubmission(assignmentId, submissionId, request));
    }
}
