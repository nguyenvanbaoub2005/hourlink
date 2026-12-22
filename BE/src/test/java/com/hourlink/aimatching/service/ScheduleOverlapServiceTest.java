package com.hourlink.aimatching.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.service.AppointmentService;
import com.hourlink.user.entity.User;
import com.hourlink.user.entity.UserAvailabilitySlot;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ScheduleOverlapServiceTest {

    @Mock UserAvailabilitySlotRepository slotRepository;
    @Mock AppointmentRepository appointmentRepository;

    ScheduleOverlapService service;

    // 2026-12-21 là Thứ 2 (ISO dayOfWeek = 1)
    private final LocalDateTime fixedNow = LocalDateTime.of(2026, 12, 21, 8, 0);

    @BeforeEach
    void setUp() {
        service = new ScheduleOverlapService(slotRepository, appointmentRepository);
    }

    @Test
    void evaluateBothStructured_returnsHighRatioAndFormattedSlots() {
        User requester = user();
        User helper = user();
        when(slotRepository.findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(any()))
                .thenReturn(List.of(
                        slot(requester, 2, 19, 0, 21, 0),
                        slot(requester, 4, 19, 0, 21, 0),
                        slot(helper, 2, 19, 0, 21, 0),
                        slot(helper, 4, 19, 0, 21, 0)));
        when(appointmentRepository.findBookedInDateRangeForUsers(
                any(), eq(LocalDate.of(2026, 12, 21)), eq(LocalDate.of(2026, 12, 27)),
                eq(AppointmentService.SCHEDULE_HOLDING_STATUSES)))
                .thenReturn(List.of());

        var results = service.evaluateForHelpersAt(
                requester.getId(), null, 60, Set.of(helper.getId()), fixedNow);

        var res = results.get(helper.getId());
        assertNotNull(res);
        assertTrue(res.usedStructuredSchedule());
        assertEquals(1.0, res.overlapRatio());
        assertEquals(2, res.matchedSlotCount());
        assertEquals(List.of("T3 (19:00–21:00)", "T5 (19:00–21:00)"), res.matchedSlots());
        assertTrue(res.reason().contains("Trùng 2 khung giờ rảnh"));
    }

    @Test
    void evaluateBothStructured_subtractsBookedAppointmentAndReturnsZero() {
        User requester = user();
        User helper = user();
        LocalDate tuesday = LocalDate.of(2026, 12, 22);
        Appointment busy = Appointment.builder()
                .provider(helper)
                .receiver(user())
                .appointmentDate(tuesday)
                .startTime(LocalTime.of(19, 0))
                .endTime(LocalTime.of(21, 0))
                .build();

        when(slotRepository.findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(any()))
                .thenReturn(List.of(
                        slot(requester, 2, 19, 0, 21, 0),
                        slot(helper, 2, 19, 0, 21, 0)));
        when(appointmentRepository.findBookedInDateRangeForUsers(any(), any(), any(), any()))
                .thenReturn(List.of(busy));

        var res = service.evaluateForHelpersAt(
                requester.getId(), null, 60, Set.of(helper.getId()), fixedNow)
                .get(helper.getId());

        assertTrue(res.usedStructuredSchedule());
        assertEquals(0.0, res.overlapRatio());
        assertEquals(0, res.matchedSlotCount());
        assertNull(res.reason());
    }

    @Test
    void evaluateHelperAgainstDesiredText_matchesWeekendEvening() {
        User requester = user();
        User helper = user();
        when(slotRepository.findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(any()))
                .thenReturn(List.of(slot(helper, 6, 18, 30, 21, 0)));
        when(appointmentRepository.findBookedInDateRangeForUsers(any(), any(), any(), any()))
                .thenReturn(List.of());

        var res = service.evaluateForHelpersAt(
                requester.getId(), "Tối cuối tuần", 60, Set.of(helper.getId()), fixedNow)
                .get(helper.getId());

        assertTrue(res.usedStructuredSchedule());
        assertEquals(0.75, res.overlapRatio());
        assertEquals(List.of("T7 (18:30–21:00)"), res.matchedSlots());
        assertTrue(res.reason().contains("Mentor có 1 khung giờ trống phù hợp"));
    }

    @Test
    void evaluateHelperAgainstDesiredText_rejectsDifferentDay() {
        User requester = user();
        User helper = user();
        when(slotRepository.findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(any()))
                .thenReturn(List.of(slot(helper, 2, 19, 0, 21, 0)));
        when(appointmentRepository.findBookedInDateRangeForUsers(any(), any(), any(), any()))
                .thenReturn(List.of());

        var res = service.evaluateForHelpersAt(
                requester.getId(), "Tối thứ 7", 60, Set.of(helper.getId()), fixedNow)
                .get(helper.getId());

        assertTrue(res.usedStructuredSchedule());
        assertEquals(0.0, res.overlapRatio());
        assertNull(res.reason());
    }

    @Test
    void evaluateUnconfiguredHelper_returnsNullOverlapForFallback() {
        User requester = user();
        User helper = user();
        when(slotRepository.findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(any()))
                .thenReturn(List.of(slot(requester, 2, 19, 0, 21, 0)));
        when(appointmentRepository.findBookedInDateRangeForUsers(any(), any(), any(), any()))
                .thenReturn(List.of());

        var res = service.evaluateForHelpersAt(
                requester.getId(), "Tối T3", 60, Set.of(helper.getId()), fixedNow)
                .get(helper.getId());

        assertFalse(res.usedStructuredSchedule());
        assertNull(res.overlapRatio());
        assertTrue(res.matchedSlots().isEmpty());
    }

    private User user() {
        User u = User.builder().email(UUID.randomUUID() + "@hourlink.vn").fullName("User").passwordHash("h").build();
        u.setId(UUID.randomUUID());
        return u;
    }

    private UserAvailabilitySlot slot(User user, int dayOfWeek, int sh, int sm, int eh, int em) {
        return UserAvailabilitySlot.builder()
                .user(user)
                .dayOfWeek(dayOfWeek)
                .startTime(LocalTime.of(sh, sm))
                .endTime(LocalTime.of(eh, em))
                .isActive(true)
                .build();
    }
}
