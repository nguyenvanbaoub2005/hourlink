package com.hourlink.assignment.enums;

/**
 * AssignmentStatus — Vòng đời trạng thái của một bài tập gắn với lịch hẹn.
 */
public enum AssignmentStatus {
    /** Mentor đã giao bài, học viên chưa nộp lần nào */
    ASSIGNED,
    /** Học viên đã nộp bài, đang chờ Mentor chấm điểm */
    SUBMITTED,
    /** Mentor chấm điểm thấp hơn ngưỡng đạt và vẫn còn lượt nộp lại */
    NEEDS_REVISION,
    /** Mentor chấm điểm đạt (>= passingScore), bài đã hoàn thành và khóa nộp */
    PASSED,
    /** Mentor chấm điểm chưa đạt và đã hết số lượt nộp tối đa */
    FAILED
}
