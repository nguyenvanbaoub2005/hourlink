package com.hourlink.gamification.controller;

import com.hourlink.common.response.ApiResponse;
import com.hourlink.gamification.dto.response.ClaimQuestResponse;
import com.hourlink.gamification.dto.response.GamificationSummaryResponse;
import com.hourlink.gamification.dto.response.LeaderboardResponse;
import com.hourlink.gamification.enums.LeaderboardPeriod;
import com.hourlink.gamification.enums.LeaderboardType;
import com.hourlink.gamification.service.GamificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Gamification", description = "Chuỗi thói quen (Streaks), Nhiệm vụ Tuần (Quests) và Bảng Vinh danh Cộng đồng")
@RestController
@RequestMapping("/gamification")
@RequiredArgsConstructor
public class GamificationController {

    private final GamificationService gamificationService;

    @Operation(summary = "Lấy chuỗi tuần và tiến độ nhiệm vụ tuần của người dùng hiện tại")
    @GetMapping("/summary")
    public ApiResponse<GamificationSummaryResponse> getMySummary() {
        return ApiResponse.success("Lấy tiến độ thói quen thành công", gamificationService.getMySummary());
    }

    @Operation(summary = "Nhận thưởng Time Credit cho nhiệm vụ tuần đã hoàn thành (idempotent)")
    @PostMapping("/quests/{questCode}/claim")
    public ApiResponse<ClaimQuestResponse> claimQuest(@PathVariable String questCode) {
        return ApiResponse.success("Xử lý nhận thưởng nhiệm vụ thành công", gamificationService.claimQuest(questCode));
    }

    @Operation(summary = "Lấy Bảng Vinh danh Cộng đồng theo kỳ và nhóm vai trò (không chứa PII)")
    @GetMapping("/leaderboard")
    public ApiResponse<LeaderboardResponse> getLeaderboard(
            @RequestParam(defaultValue = "MONTH") LeaderboardPeriod period,
            @RequestParam(defaultValue = "MENTOR") LeaderboardType type
    ) {
        return ApiResponse.success("Lấy bảng vinh danh thành công",
                gamificationService.getLeaderboard(period, type));
    }
}
