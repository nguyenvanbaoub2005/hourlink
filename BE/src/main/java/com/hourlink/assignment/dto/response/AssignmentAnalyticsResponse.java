package com.hourlink.assignment.dto.response;

import com.hourlink.assignment.enums.AssignmentStatus;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * AssignmentAnalyticsResponse — Dữ liệu thống kê tiến bộ học tập & hồ sơ thành tích
 * tính toán 100% từ bản ghi thật trong DB (không mock).
 */
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AssignmentAnalyticsResponse {

    /** Vai trò đang thống kê: LEARNER hoặc MENTOR */
    String role;

    int totalAssignments;
    int requiredAssignments;
    int gradedCount;
    int passedCount;
    int needsRevisionCount;
    int failedCount;
    int waitingGradeCount;
    int notSubmittedCount;
    int overdueCount;

    /** Điểm trung bình quy đổi thang 10 trên các bài đã chấm (null nếu chưa chấm bài nào) */
    BigDecimal averageScore;
    String averageGradeLabel;

    /** Tỷ lệ Đạt (%) trên tổng số bài đã chấm (null nếu gradedCount == 0) */
    BigDecimal passRatePercent;

    /** Tổng số lượt nộp bài thực tế */
    int totalSubmissions;
    int lateSubmissions;

    /** Tỷ lệ nộp bài đúng hạn (%) trên tổng lượt nộp (null nếu totalSubmissions == 0) */
    BigDecimal onTimeRatePercent;

    /** Chỉ số riêng Học viên: điểm cao nhất, gần nhất và chênh lệch so với bài chấm liền trước */
    BigDecimal bestScore;
    BigDecimal latestScore;
    BigDecimal scoreDelta;

    /** Chỉ số riêng Mentor: thời gian chấm trung bình (giờ) và số bài chờ chấm quá 7 ngày */
    BigDecimal avgGradingHours;
    int pendingGradeOver7DaysCount;

    /** Phân bố xếp loại (Xuất sắc / Giỏi / Khá / Đạt / Cần cải thiện) */
    List<GradeBucket> gradeDistribution;

    /** Chuỗi điểm theo thời gian tăng dần (tối đa 10 bài chấm gần nhất) */
    List<ScoreTrendPoint> scoreTrend;

    /** Tổng hợp tiến bộ theo từng kỹ năng */
    List<SkillBreakdownItem> skillBreakdown;

    /** Các bài tập nổi bật đã đạt (tối đa 6 bài) cho phần Portfolio */
    List<PortfolioHighlightItem> highlights;

    @Getter
    @Setter
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class GradeBucket {
        String key;
        String label;
        int count;
        BigDecimal percent;
        String color;
    }

    @Getter
    @Setter
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class ScoreTrendPoint {
        UUID assignmentId;
        String title;
        String skillName;
        BigDecimal score;
        String gradeLabel;
        AssignmentStatus status;
        Instant gradedAt;
    }

    @Getter
    @Setter
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class SkillBreakdownItem {
        String skillName;
        String categoryName;
        int totalCount;
        int gradedCount;
        int passedCount;
        BigDecimal averageScore;
        BigDecimal passRatePercent;
        String averageGradeLabel;
    }

    @Getter
    @Setter
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class PortfolioHighlightItem {
        UUID assignmentId;
        String title;
        String skillName;
        String partnerName;
        BigDecimal score;
        String gradeLabel;
        Instant gradedAt;
    }
}
