package com.hourlink.assignment.enums;

/**
 * GradingMode — Chế độ chấm điểm của bài tập.
 */
public enum GradingMode {
    /** Chấm 1 điểm tổng trên thang maxScore (mặc định 10.00), tự quy đổi về thang 10 */
    TOTAL_SCORE,
    /** Chia 2–6 mục điểm (barem), tổng điểm các mục tự cộng & quy đổi về thang 10 */
    CRITERIA_SUM
}
