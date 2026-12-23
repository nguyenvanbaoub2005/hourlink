package com.hourlink.gamification.enums;

import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.Locale;

/**
 * QuestCode — Danh mục nhiệm vụ tuần chuẩn của HourLink.
 */
@Getter
@RequiredArgsConstructor
public enum QuestCode {
    COMPLETE_SESSION(
            "Hoàn thành 1 buổi học",
            "Hoàn tất ít nhất 1 buổi hỗ trợ (Mentor hoặc Học viên) trong tuần này",
            1,
            0.5,
            "/(tabs)/appointments"
    ),
    SUBMIT_ASSIGNMENT_ON_TIME(
            "Nộp đúng hạn 1 bài tập",
            "Nộp ít nhất 1 bài tập đúng hạn trong tuần này",
            1,
            0.5,
            "/profile/assignments"
    ),
    JOIN_COMMUNITY_ACTIVITY(
            "Tham gia 1 hoạt động cộng đồng",
            "Được tổ chức xác nhận tham gia 1 hoạt động cộng đồng trong tuần này",
            1,
            0.5,
            "/(tabs)/home?tab=community"
    );

    private final String title;
    private final String description;
    private final int target;
    private final double rewardTc;
    private final String actionRoute;

    public static QuestCode fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Mã nhiệm vụ không được để trống.");
        }
        try {
            return QuestCode.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "Mã nhiệm vụ không hợp lệ: " + raw);
        }
    }
}
