package com.hourlink.assignment.service;

import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import com.hourlink.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AssignmentReminderSchedulerTest {

    @Mock
    private AssignmentRepository assignmentRepository;

    @Mock
    private NotificationService notificationService;

    private AssignmentReminderScheduler scheduler;
    private User mentor;
    private User learner;

    @BeforeEach
    void setUp() {
        scheduler = new AssignmentReminderScheduler(assignmentRepository, notificationService);
        mentor = new User();
        mentor.setId(UUID.randomUUID());
        mentor.setEmail("mentor@hourlink.vn");
        mentor.setFullName("Nguyễn Văn Mentor");

        learner = new User();
        learner.setId(UUID.randomUUID());
        learner.setEmail("learner@hourlink.vn");
        learner.setFullName("Trần Thị Học Viên");
    }

    private Assignment buildAssignment(Instant dueAt, boolean allowLate) {
        Assignment a = Assignment.builder()
                .mentor(mentor)
                .learner(learner)
                .title("Bài tập Ngữ pháp N3")
                .description("Hoàn thành bài tập")
                .dueAt(dueAt)
                .allowLateSubmission(allowLate)
                .status(AssignmentStatus.ASSIGNED)
                .build();
        a.setId(UUID.randomUUID());
        return a;
    }

    @Test
    void sends24hReminderOnceAndDoesNotDuplicate() {
        Instant now = Instant.parse("2026-12-20T06:00:00Z");
        Assignment assignment = buildAssignment(now.plus(Duration.ofHours(18)), true);

        when(assignmentRepository.findReminderCandidates(anyCollection(), eq(now.plus(Duration.ofHours(24)))))
                .thenReturn(List.of(assignment));

        int firstRun = scheduler.processRemindersAt(now);
        assertEquals(1, firstRun);
        assertEquals(now, assignment.getReminder24hSentAt());
        assertNull(assignment.getReminder2hSentAt());
        assertNull(assignment.getOverdueNotifiedAt());

        verify(notificationService, times(1)).createNotification(
                eq(learner),
                isNull(),
                eq(NotificationType.ASSIGNMENT_DUE_SOON),
                contains("24 giờ"),
                contains("Bài tập Ngữ pháp N3"),
                eq(assignment.getId())
        );

        // Chạy lại cùng thời điểm → không gửi trùng
        int secondRun = scheduler.processRemindersAt(now.plus(Duration.ofMinutes(5)));
        assertEquals(0, secondRun);
        verify(notificationService, times(1)).createNotification(any(), any(), any(), any(), any(), any());
    }

    @Test
    void sends2hUrgentReminderAndSuppressesRetroactive24h() {
        Instant now = Instant.parse("2026-12-20T06:00:00Z");
        Assignment assignment = buildAssignment(now.plus(Duration.ofMinutes(90)), true);

        when(assignmentRepository.findReminderCandidates(anyCollection(), eq(now.plus(Duration.ofHours(24)))))
                .thenReturn(List.of(assignment));

        int count = scheduler.processRemindersAt(now);
        assertEquals(1, count);
        assertEquals(now, assignment.getReminder2hSentAt());
        assertEquals(now, assignment.getReminder24hSentAt());
        assertNull(assignment.getOverdueNotifiedAt());

        verify(notificationService, times(1)).createNotification(
                eq(learner),
                isNull(),
                eq(NotificationType.ASSIGNMENT_DUE_SOON),
                contains("2 giờ"),
                contains("Bài tập Ngữ pháp N3"),
                eq(assignment.getId())
        );
    }

    @Test
    void sendsOverdueToLearnerAndMentorOnce() {
        Instant now = Instant.parse("2026-12-20T06:00:00Z");
        Assignment assignment = buildAssignment(now.minus(Duration.ofMinutes(15)), false);

        when(assignmentRepository.findReminderCandidates(anyCollection(), eq(now.plus(Duration.ofHours(24)))))
                .thenReturn(List.of(assignment));

        int count = scheduler.processRemindersAt(now);
        assertEquals(1, count);
        assertEquals(now, assignment.getOverdueNotifiedAt());
        assertEquals(now, assignment.getReminder24hSentAt());
        assertEquals(now, assignment.getReminder2hSentAt());

        ArgumentCaptor<String> bodyCaptor = ArgumentCaptor.forClass(String.class);
        verify(notificationService, times(1)).createNotification(
                eq(learner),
                isNull(),
                eq(NotificationType.ASSIGNMENT_OVERDUE),
                eq("Bài tập đã quá hạn nộp"),
                bodyCaptor.capture(),
                eq(assignment.getId())
        );
        assertTrue(bodyCaptor.getValue().contains("gia hạn"));

        verify(notificationService, times(1)).createNotification(
                eq(mentor),
                isNull(),
                eq(NotificationType.ASSIGNMENT_OVERDUE),
                eq("Học viên chưa nộp bài quá hạn"),
                contains("Trần Thị Học Viên"),
                eq(assignment.getId())
        );

        // Không gửi lặp lại ở chu kỳ sau
        assertEquals(0, scheduler.processRemindersAt(now.plus(Duration.ofMinutes(10))));
    }

    @Test
    void skipsAssignmentWhenDueDateIsMoreThan24HoursAway() {
        Instant now = Instant.parse("2026-12-20T06:00:00Z");
        Assignment assignment = buildAssignment(now.plus(Duration.ofHours(30)), true);

        when(assignmentRepository.findReminderCandidates(anyCollection(), eq(now.plus(Duration.ofHours(24)))))
                .thenReturn(List.of(assignment));

        int count = scheduler.processRemindersAt(now);
        assertEquals(0, count);
        verify(notificationService, never()).createNotification(any(), any(), any(), any(), any(), any());
        verify(assignmentRepository, never()).save(any());
    }
}
