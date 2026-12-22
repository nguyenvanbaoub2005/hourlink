package com.hourlink.aichat.dto;

import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.assignment.enums.AssignmentStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/**
 * Ảnh chụp dữ liệu chỉ-đọc gọn nhẹ của chính người dùng đang đăng nhập để làm ngữ cảnh cho Trợ lý AI.
 * Tuyệt đối KHÔNG chứa email, số điện thoại, mật khẩu hay thông tin định danh riêng tư của bất kỳ ai.
 */
public record AiUserContextSnapshot(
        UUID userId,
        String fullName,
        String region,
        double reputationScore,
        int completedSessions,
        double walletBalance,
        double walletHeldAmount,
        double walletTotalEarned,
        double walletTotalUsed,
        int weeklyAvailabilitySlotCount,
        List<UpcomingAppointmentItem> upcomingAppointments,
        List<AssignmentItem> learnerTodoAssignments,
        List<AssignmentItem> mentorToGradeAssignments,
        int gradedLearnerAssignmentsCount,
        int passedLearnerAssignmentsCount,
        Double learnerAvgScore,
        List<SkillMatchItem> matchingSkills
) {
    public record UpcomingAppointmentItem(
            UUID id,
            String title,
            String role,
            String partnerName,
            LocalDate appointmentDate,
            LocalTime startTime,
            LocalTime endTime,
            AppointmentStatus status,
            String meetingType,
            double timeCreditAmount
    ) {
    }

    public record AssignmentItem(
            UUID id,
            String title,
            AssignmentStatus status,
            Instant dueAt,
            boolean overdue,
            String counterpartyName,
            String skillName,
            Double latestScore
    ) {
    }

    public record SkillMatchItem(
            UUID skillId,
            String skillName,
            String categoryName,
            String level,
            String format,
            UUID mentorId,
            String mentorName,
            double mentorReputation,
            int mentorCompletedSessions,
            String mentorRegion,
            boolean keywordMatched
    ) {
    }
}
