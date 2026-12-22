package com.hourlink.aichat.service;

import com.hourlink.aichat.dto.AiUserContextSnapshot;
import com.hourlink.aichat.dto.AiUserContextSnapshot.AssignmentItem;
import com.hourlink.aichat.dto.AiUserContextSnapshot.SkillMatchItem;
import com.hourlink.aichat.dto.AiUserContextSnapshot.UpcomingAppointmentItem;

import java.time.format.DateTimeFormatter;

/**
 * Bộ trả lời thông minh đọc từ {@link AiUserContextSnapshot} thật khi chưa có GEMINI_API_KEY
 * hoặc khi Gemini tạm thời lỗi trước lúc gửi token đầu tiên.
 */
final class ContextAwareFallback {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private ContextAwareFallback() {
    }

    static String answer(String question, AiUserContextSnapshot snapshot) {
        if (snapshot == null) {
            return FaqFallback.answer(question);
        }
        String q = AiUserContextService.normalize(question);

        boolean asksOverview = AiUserContextService.hasAnyPhrase(q,
                "tuan nay", "hom nay", "tinh hinh", "tong quan", "can lam gi");
        boolean asksPersonalWallet = AiUserContextService.hasAnyPhrase(q,
                "so du", "con bao nhieu", "vi cua toi", "bao nhieu tc", "bao nhieu time credit")
                || (AiUserContextService.hasAnyWordOrPhrase(q, "vi", "tc")
                        && AiUserContextService.hasAnyPhrase(q, "toi", "minh", "hien tai", "con"));
        boolean asksAssignments = AiUserContextService.hasAnyPhrase(q,
                "bai tap", "tien do", "han nop", "cham bai", "lam bai nao truoc", "diem", "nop bai");
        boolean asksSchedule = AiUserContextService.hasAnyPhrase(q,
                "lich hen", "buoi hoc", "sap toi", "lich ranh");
        boolean asksFaqTopic = AiUserContextService.hasAnyPhrase(q,
                "bao cao", "chan", "vi pham", "cong dong", "minh chung", "huy lich", "doi lich");
        boolean asksMentor = !asksFaqTopic && (AiUserContextService.hasAnyPhrase(q,
                "mentor", "goi y", "tim", "nguoi ho tro", "day", "hoc")
                || snapshot.matchingSkills().stream().anyMatch(SkillMatchItem::keywordMatched));

        if (asksOverview) {
            return buildOverview(snapshot);
        }
        if (asksPersonalWallet) {
            StringBuilder sb = new StringBuilder(buildWalletSummary(snapshot));
            if (asksMentor && !snapshot.matchingSkills().isEmpty()) {
                sb.append("\n\n").append(buildMentorSummary(snapshot));
            }
            return sb.toString();
        }
        if (asksAssignments) {
            return buildAssignmentSummary(snapshot);
        }
        if (asksSchedule) {
            return buildScheduleSummary(snapshot);
        }
        if (asksMentor && !snapshot.matchingSkills().isEmpty()) {
            return buildMentorSummary(snapshot);
        }
        return FaqFallback.answer(question);
    }

    private static String buildOverview(AiUserContextSnapshot s) {
        StringBuilder sb = new StringBuilder();
        sb.append("Tổng quan hiện tại của ").append(s.fullName()).append(":\n");
        sb.append("- Ví Time Credit: khả dụng **")
                .append(AiUserContextService.formatTc(s.walletBalance())).append(" TC**")
                .append(" (đang tạm giữ ").append(AiUserContextService.formatTc(s.walletHeldAmount())).append(" TC).\n");

        if (s.upcomingAppointments().isEmpty()) {
            sb.append("- Lịch hẹn sắp tới: hiện chưa có buổi học nào được lên lịch.\n");
        } else {
            sb.append("- Lịch hẹn sắp tới (").append(s.upcomingAppointments().size()).append("):\n");
            for (UpcomingAppointmentItem apt : s.upcomingAppointments()) {
                sb.append("  • ").append(apt.title())
                        .append(" với ").append(apt.partnerName())
                        .append(" (").append(formatAptTime(apt)).append(")\n");
            }
        }

        if (s.learnerTodoAssignments().isEmpty()) {
            sb.append("- Bài tập cần làm: không có bài nào đang tồn đọng.\n");
        } else {
            AssignmentItem first = s.learnerTodoAssignments().get(0);
            sb.append("- Bài tập cần làm: **").append(s.learnerTodoAssignments().size()).append(" bài**. ")
                    .append("Nên ưu tiên: \"").append(first.title()).append("\"")
                    .append(first.overdue() ? " (ĐÃ QUÁ HẠN)." : " (hạn " + AiUserContextService.formatInstant(first.dueAt()) + ").")
                    .append('\n');
        }

        if (!s.mentorToGradeAssignments().isEmpty()) {
            sb.append("- Bài chờ chấm (vai trò Mentor): **")
                    .append(s.mentorToGradeAssignments().size()).append(" bài**.\n");
        }
        sb.append("\nBạn có thể bấm trực tiếp các thẻ hành động bên dưới để mở nhanh.");
        return sb.toString();
    }

    private static String buildWalletSummary(AiUserContextSnapshot s) {
        return "Thông tin Ví Time Credit của bạn:\n"
                + "- Số dư khả dụng: " + AiUserContextService.formatTc(s.walletBalance()) + " TC\n"
                + "- Đang tạm giữ (Escrow): " + AiUserContextService.formatTc(s.walletHeldAmount()) + " TC\n"
                + "- Tổng đã kiếm: " + AiUserContextService.formatTc(s.walletTotalEarned()) + " TC\n"
                + "- Tổng đã sử dụng: " + AiUserContextService.formatTc(s.walletTotalUsed()) + " TC\n"
                + "Bạn có thể bấm thẻ \"Mở Ví Time Credit\" bên dưới để xem chi tiết giao dịch.";
    }

    private static String buildAssignmentSummary(AiUserContextSnapshot s) {
        StringBuilder sb = new StringBuilder();
        sb.append("Tiến độ bài tập của bạn:\n");
        sb.append("- Đã chấm: ").append(s.gradedLearnerAssignmentsCount())
                .append(" bài | Đạt: ").append(s.passedLearnerAssignmentsCount()).append(" bài");
        if (s.learnerAvgScore() != null) {
            sb.append(" | Điểm TB: ").append(AiUserContextService.formatTc(s.learnerAvgScore())).append("/10");
        }
        sb.append(".\n");

        if (s.learnerTodoAssignments().isEmpty()) {
            sb.append("- Hiện bạn không còn bài tập nào phải nộp.\n");
        } else {
            sb.append("- Bài tập cần làm (ưu tiên từ trên xuống):\n");
            for (AssignmentItem item : s.learnerTodoAssignments()) {
                sb.append("  • ").append(item.title())
                        .append(" — hạn ").append(AiUserContextService.formatInstant(item.dueAt()))
                        .append(item.overdue() ? " [QUÁ HẠN]" : "")
                        .append('\n');
            }
            sb.append("Gợi ý: hãy hoàn thành bài \"").append(s.learnerTodoAssignments().get(0).title()).append("\" trước.\n");
        }

        if (!s.mentorToGradeAssignments().isEmpty()) {
            sb.append("- Bạn đang có ").append(s.mentorToGradeAssignments().size())
                    .append(" bài nộp từ học viên chờ chấm điểm.\n");
        }
        return sb.toString().trim();
    }

    private static String buildScheduleSummary(AiUserContextSnapshot s) {
        StringBuilder sb = new StringBuilder();
        if (s.upcomingAppointments().isEmpty()) {
            sb.append("Hiện bạn chưa có lịch hẹn sắp tới hoặc đang diễn ra.\n");
        } else {
            sb.append("Lịch hẹn sắp tới của bạn (").append(s.upcomingAppointments().size()).append("):\n");
            for (UpcomingAppointmentItem apt : s.upcomingAppointments()) {
                sb.append("- ").append(apt.title())
                        .append(" (").append("MENTOR".equals(apt.role()) ? "Mentor" : "Học viên")
                        .append(" · với ").append(apt.partnerName())
                        .append(" · ").append(formatAptTime(apt))
                        .append(" · ").append(AiUserContextService.formatTc(apt.timeCreditAmount())).append(" TC)\n");
            }
        }
        sb.append("Lịch rảnh hàng tuần đang bật: ").append(s.weeklyAvailabilitySlotCount()).append(" khung giờ.");
        return sb.toString();
    }

    private static String buildMentorSummary(AiUserContextSnapshot s) {
        StringBuilder sb = new StringBuilder("Gợi ý mentor phù hợp trên HourLink:\n");
        for (SkillMatchItem skill : s.matchingSkills()) {
            sb.append("- ").append(skill.mentorName())
                    .append(" — kỹ năng: ").append(skill.skillName())
                    .append(" (uy tín ").append(AiUserContextService.formatTc(skill.mentorReputation()))
                    .append(", ").append(skill.mentorCompletedSessions()).append(" buổi");
            if (skill.format() != null) {
                sb.append(", ").append(skill.format());
            }
            sb.append(")\n");
        }
        sb.append("Bấm vào thẻ mentor bên dưới để gửi lời mời trực tiếp.");
        return sb.toString();
    }

    private static String formatAptTime(UpcomingAppointmentItem apt) {
        String date = apt.appointmentDate() != null ? DATE_FMT.format(apt.appointmentDate()) : "?";
        String start = apt.startTime() != null ? TIME_FMT.format(apt.startTime()) : "?";
        String end = apt.endTime() != null ? TIME_FMT.format(apt.endTime()) : "?";
        return date + " " + start + "–" + end;
    }
}
