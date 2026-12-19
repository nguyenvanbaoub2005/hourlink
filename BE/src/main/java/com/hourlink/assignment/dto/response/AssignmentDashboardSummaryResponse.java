package com.hourlink.assignment.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AssignmentDashboardSummaryResponse {
    /** Số bài học viên cần làm (ASSIGNED + NEEDS_REVISION) */
    long learnerTodoCount;
    /** Số bài học viên đang chờ mentor chấm (SUBMITTED) */
    long learnerWaitingCount;
    /** Số bài mentor cần chấm (SUBMITTED) */
    long mentorToGradeCount;
    /** Số bài mentor đang giao, chưa nộp xong (ASSIGNED + NEEDS_REVISION) */
    long mentorActiveCount;
    /** Tổng số mục cần hành động ngay (learnerTodoCount + mentorToGradeCount) */
    long totalActionNeeded;
}
