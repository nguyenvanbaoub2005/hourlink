package com.hourlink.user.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.user.dto.AvailabilitySlotRequest;
import com.hourlink.user.dto.TimeRangeDto;
import com.hourlink.user.dto.UpdateAvailabilityRequest;
import com.hourlink.user.entity.User;
import com.hourlink.user.entity.UserAvailabilitySlot;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserAvailabilityServiceTest {

    @Mock UserRepository userRepository;
    @Mock UserAvailabilitySlotRepository slotRepository;
    @Mock AppointmentRepository appointmentRepository;

    UserAvailabilityService service;
    User user;

    @BeforeEach
    void setUp() {
        service = new UserAvailabilityService(userRepository, slotRepository, appointmentRepository);
        user = User.builder()
                .email("mentor@hourlink.vn")
                .fullName("Mentor Test")
                .passwordHash("hash")
                .build();
        user.setId(UUID.randomUUID());
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void replaceMyAvailability_savesValidSortedSlots() {
        authenticate(user);
        UpdateAvailabilityRequest req = UpdateAvailabilityRequest.builder()
                .slots(List.of(
                        slotReq(5, 19, 0, 21, 0),
                        slotReq(1, 18, 0, 20, 0),
                        slotReq(1, 20, 0, 21, 30)
                ))
                .build();

        when(slotRepository.saveAll(any())).thenAnswer(inv -> {
            List<UserAvailabilitySlot> list = inv.getArgument(0);
            for (UserAvailabilitySlot s : list) {
                s.setId(UUID.randomUUID());
            }
            return list;
        });

        var result = service.replaceMyAvailability(req);

        assertEquals(3, result.size());
        assertEquals(1, result.get(0).getDayOfWeek());
        assertEquals(LocalTime.of(18, 0), result.get(0).getStartTime());
        assertEquals(LocalTime.of(20, 0), result.get(1).getStartTime());
        assertEquals(5, result.get(2).getDayOfWeek());
        verify(slotRepository).deleteByUser_Id(user.getId());
        verify(slotRepository).flush();
    }

    @Test
    void replaceMyAvailability_rejectsOverlappingSlotsOnSameDay() {
        authenticate(user);
        UpdateAvailabilityRequest req = UpdateAvailabilityRequest.builder()
                .slots(List.of(
                        slotReq(2, 18, 0, 20, 0),
                        slotReq(2, 19, 30, 21, 0)
                ))
                .build();

        AppException err = assertThrows(AppException.class, () -> service.replaceMyAvailability(req));
        assertEquals(ErrorCode.INVALID_REQUEST, err.getErrorCode());
        verify(slotRepository, never()).deleteByUser_Id(any());
        verify(slotRepository, never()).saveAll(any());
    }

    @Test
    void replaceMyAvailability_rejectsShortOrInvalidSlots() {
        authenticate(user);
        UpdateAvailabilityRequest tooShort = UpdateAvailabilityRequest.builder()
                .slots(List.of(slotReq(3, 19, 0, 19, 20)))
                .build();
        assertEquals(ErrorCode.INVALID_REQUEST,
                assertThrows(AppException.class, () -> service.replaceMyAvailability(tooShort)).getErrorCode());

        UpdateAvailabilityRequest reversed = UpdateAvailabilityRequest.builder()
                .slots(List.of(slotReq(3, 20, 0, 19, 0)))
                .build();
        assertEquals(ErrorCode.INVALID_REQUEST,
                assertThrows(AppException.class, () -> service.replaceMyAvailability(reversed)).getErrorCode());
    }

    @Test
    void subtractBusyIntervals_splitsFreeWindowCleanly() {
        LocalDate future = LocalDate.of(2026, 12, 28);
        LocalDateTime now = LocalDateTime.of(2026, 12, 20, 10, 0);

        var free = UserAvailabilityService.subtractBusyIntervals(
                List.of(range(18, 0, 22, 0)),
                List.of(range(19, 0, 20, 0)),
                future,
                now,
                30
        );

        assertEquals(2, free.size());
        assertEquals(LocalTime.of(18, 0), free.get(0).getStartTime());
        assertEquals(LocalTime.of(19, 0), free.get(0).getEndTime());
        assertEquals(LocalTime.of(20, 0), free.get(1).getStartTime());
        assertEquals(LocalTime.of(22, 0), free.get(1).getEndTime());
    }

    @Test
    void subtractBusyIntervals_dropsRemainderShorterThan30Minutes() {
        LocalDate future = LocalDate.of(2026, 12, 28);
        LocalDateTime now = LocalDateTime.of(2026, 12, 20, 10, 0);

        var free = UserAvailabilityService.subtractBusyIntervals(
                List.of(range(18, 0, 20, 20)),
                List.of(range(18, 20, 20, 0)),
                future,
                now,
                30
        );

        assertTrue(free.isEmpty());
    }

    @Test
    void subtractBusyIntervals_trimsPastHoursWhenDateIsToday() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        LocalDateTime now = LocalDateTime.of(2026, 12, 20, 18, 35);

        var free = UserAvailabilityService.subtractBusyIntervals(
                List.of(range(18, 0, 21, 0)),
                List.of(),
                today,
                now,
                30
        );

        assertEquals(1, free.size());
        assertEquals(LocalTime.of(18, 45), free.get(0).getStartTime());
        assertEquals(LocalTime.of(21, 0), free.get(0).getEndTime());
    }

    @Test
    void getUserAvailabilityForDate_whenNoWeeklyScheduleConfigured_reportsFalseAndReturnsBooked() {
        LocalDate target = LocalDate.of(2026, 12, 28);
        Appointment booked = Appointment.builder()
                .appointmentDate(target)
                .startTime(LocalTime.of(19, 0))
                .endTime(LocalTime.of(20, 0))
                .status(AppointmentStatus.CONFIRMED)
                .build();

        when(userRepository.existsById(user.getId())).thenReturn(true);
        when(slotRepository.existsByUser_IdAndIsActiveTrue(user.getId())).thenReturn(false);
        when(slotRepository.findByUser_IdAndDayOfWeekAndIsActiveTrueOrderByStartTimeAsc(
                eq(user.getId()), eq(target.getDayOfWeek().getValue()))).thenReturn(List.of());
        when(appointmentRepository.findBookedOnDate(
                eq(user.getId()), eq(target), any())).thenReturn(List.of(booked));

        var res = service.getUserAvailabilityForDateAt(user.getId(), target, LocalDateTime.of(2026, 12, 20, 10, 0));

        assertFalse(res.isHasConfiguredSchedule());
        assertTrue(res.getConfiguredSlots().isEmpty());
        assertTrue(res.getAvailableSlots().isEmpty());
        assertEquals(1, res.getBookedSlots().size());
        assertEquals(LocalTime.of(19, 0), res.getBookedSlots().get(0).getStartTime());
    }

    private AvailabilitySlotRequest slotReq(int day, int sh, int sm, int eh, int em) {
        return AvailabilitySlotRequest.builder()
                .dayOfWeek(day)
                .startTime(LocalTime.of(sh, sm))
                .endTime(LocalTime.of(eh, em))
                .build();
    }

    private TimeRangeDto range(int sh, int sm, int eh, int em) {
        return TimeRangeDto.builder()
                .startTime(LocalTime.of(sh, sm))
                .endTime(LocalTime.of(eh, em))
                .build();
    }

    private void authenticate(User u) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(u.getEmail(), null, List.of()));
        when(userRepository.findByEmail(u.getEmail())).thenReturn(Optional.of(u));
    }
}
