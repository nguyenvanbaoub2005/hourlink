package com.hourlink.user.controller;

import com.hourlink.common.response.ApiResponse;
import com.hourlink.user.dto.AvailabilitySlotResponse;
import com.hourlink.user.dto.DayAvailabilityResponse;
import com.hourlink.user.dto.UpdateAvailabilityRequest;
import com.hourlink.user.service.UserAvailabilityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Tag(name = "User Availability", description = "Quản lý lịch rảnh theo tuần và tra cứu khung giờ trống theo ngày")
@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class UserAvailabilityController {

    UserAvailabilityService availabilityService;

    @Operation(summary = "Xem lịch rảnh hàng tuần của bản thân")
    @GetMapping("/me/availability")
    public ApiResponse<List<AvailabilitySlotResponse>> getMyAvailability() {
        return ApiResponse.success(availabilityService.getMyAvailability());
    }

    @Operation(summary = "Cập nhật toàn bộ lịch rảnh hàng tuần của bản thân")
    @PutMapping("/me/availability")
    public ApiResponse<List<AvailabilitySlotResponse>> updateMyAvailability(
            @Valid @RequestBody UpdateAvailabilityRequest request) {
        return ApiResponse.success("Đã cập nhật lịch rảnh hàng tuần",
                availabilityService.replaceMyAvailability(request));
    }

    @Operation(summary = "Xem lịch rảnh hàng tuần công khai của một người dùng")
    @GetMapping("/{id}/availability/weekly")
    public ApiResponse<List<AvailabilitySlotResponse>> getUserWeeklyAvailability(@PathVariable UUID id) {
        return ApiResponse.success(availabilityService.getUserWeeklyAvailability(id));
    }

    @Operation(summary = "Xem các khung giờ còn trống và đã bận của người dùng theo ngày")
    @GetMapping("/{id}/availability")
    public ApiResponse<DayAvailabilityResponse> getUserAvailabilityForDate(
            @PathVariable UUID id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.success(availabilityService.getUserAvailabilityForDate(id, date));
    }
}
