package com.hourlink.assignment.service;

import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * AssignmentReminderScheduler — Chạy định kỳ tự động quét bài tập sắp đến hạn
 * (trước 24 giờ, trước 2 giờ) và bài tập đã quá hạn nộp để gửi thông báo in-app + push.
 *
 * <p>Chống gửi trùng bằng 3 mốc thời gian lưu trên bản ghi {@link Assignment}:
 * {@code reminder24hSentAt}, {@code reminder2hSentAt}, {@code overdueNotifiedAt}.
 * Khi mentor cập nhật/gia hạn {@code dueAt}, 3 mốc này được reset tự động.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AssignmentReminderScheduler {

    private static final Set<AssignmentStatus> ACTIONABLE_STATUSES =
            EnumSet.of(AssignmentStatus.ASSIGNED, AssignmentStatus.NEEDS_REVISION);
    private static final Duration REMINDER_24H = Duration.ofHours(24);
    private static final Duration REMINDER_2H = Duration.ofHours(2);
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DUE_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM");

    private final AssignmentRepository assignmentRepository;
    private final NotificationService notificationService;

    @Scheduled(fixedDelayString = "${assignment.reminder-delay-ms:300000}")
    @Transactional
    public void processReminders() {
        processRemindersAt(Instant.now());
    }

    int processRemindersAt(Instant now) {
        Instant horizon = now.plus(REMINDER_24H);
        List<Assignment> candidates = assignmentRepository.findReminderCandidates(ACTIONABLE_STATUSES, horizon);
        if (candidates.isEmpty()) {
            return 0;
        }

        int notifiedCount = 0;
        for (Assignment assignment : candidates) {
            Instant dueAt = assignment.getDueAt();
            if (dueAt == null) {
                continue;
            }

            boolean changed = false;

            // 1. Đã quá hạn nộp (now >= dueAt)
            if (!now.isBefore(dueAt)) {
                if (assignment.getOverdueNotifiedAt() == null) {
                    String learnerBody = assignment.isAllowLateSubmission()
                            ? "Bài tập \"" + assignment.getTitle() + "\" đã quá hạn nộp. Bạn vẫn có thể nộp trễ (sẽ gắn nhãn Nộp trễ)."
                            : "Bài tập \"" + assignment.getTitle() + "\" đã quá hạn nộp. Hãy liên hệ người hướng dẫn nếu cần gia hạn.";

                    notificationService.createNotification(
                            assignment.getLearner(),
                            null,
                            NotificationType.ASSIGNMENT_OVERDUE,
                            "Bài tập đã quá hạn nộp",
                            learnerBody,
                            assignment.getId()
                    );

                    String learnerName = assignment.getLearner() != null && assignment.getLearner().getFullName() != null
                            ? assignment.getLearner().getFullName()
                            : "Học viên";
                    notificationService.createNotification(
                            assignment.getMentor(),
                            null,
                            NotificationType.ASSIGNMENT_OVERDUE,
                            "Học viên chưa nộp bài quá hạn",
                            learnerName + " chưa nộp bài tập \"" + assignment.getTitle() + "\" sau hạn nộp.",
                            assignment.getId()
                    );

                    assignment.setOverdueNotifiedAt(now);
                    // Không gửi ngược thông báo "sắp hết hạn" cho bài đã quá hạn
                    if (assignment.getReminder24hSentAt() == null) {
                        assignment.setReminder24hSentAt(now);
                    }
                    if (assignment.getReminder2hSentAt() == null) {
                        assignment.setReminder2hSentAt(now);
                    }
                    changed = true;
                    notifiedCount++;
                }
            }
            // 2. Mốc khẩn cấp: còn <= 2 giờ trước hạn nộp
            else if (!now.isBefore(dueAt.minus(REMINDER_2H))) {
                if (assignment.getReminder2hSentAt() == null) {
                    String dueText = DUE_FMT.format(dueAt.atZone(VN_ZONE));
                    notificationService.createNotification(
                            assignment.getLearner(),
                            null,
                            NotificationType.ASSIGNMENT_DUE_SOON,
                            "Sắp hết hạn nộp bài (dưới 2 giờ)",
                            "Bài tập \"" + assignment.getTitle() + "\" đến hạn lúc " + dueText + ". Hãy hoàn thành và nộp bài sớm nhé!",
                            assignment.getId()
                    );
                    assignment.setReminder2hSentAt(now);
                    if (assignment.getReminder24hSentAt() == null) {
                        assignment.setReminder24hSentAt(now);
                    }
                    changed = true;
                    notifiedCount++;
                }
            }
            // 3. Mốc nhắc sớm: còn <= 24 giờ trước hạn nộp
            else if (!now.isBefore(dueAt.minus(REMINDER_24H))) {
                if (assignment.getReminder24hSentAt() == null) {
                    String dueText = DUE_FMT.format(dueAt.atZone(VN_ZONE));
                    notificationService.createNotification(
                            assignment.getLearner(),
                            null,
                            NotificationType.ASSIGNMENT_DUE_SOON,
                            "Nhắc hạn nộp bài tập (dưới 24 giờ)",
                            "Bài tập \"" + assignment.getTitle() + "\" sẽ đến hạn lúc " + dueText + ". Đừng quên nộp bài đúng hạn!",
                            assignment.getId()
                    );
                    assignment.setReminder24hSentAt(now);
                    changed = true;
                    notifiedCount++;
                }
            }

            if (changed) {
                assignmentRepository.save(assignment);
            }
        }

        if (notifiedCount > 0) {
            log.info("AssignmentReminderScheduler processed {} reminder notifications", notifiedCount);
        }
        return notifiedCount;
    }
}
