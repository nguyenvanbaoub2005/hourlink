package com.hourlink.user.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.service.AppointmentService;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.user.dto.AvailabilitySlotRequest;
import com.hourlink.user.dto.AvailabilitySlotResponse;
import com.hourlink.user.dto.DayAvailabilityResponse;
import com.hourlink.user.dto.TimeRangeDto;
import com.hourlink.user.dto.UpdateAvailabilityRequest;
import com.hourlink.user.entity.User;
import com.hourlink.user.entity.UserAvailabilitySlot;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserAvailabilityService {

    private static final int MIN_SLOT_DURATION_MINUTES = 30;
    private static final int MAX_SLOTS_PER_WEEK = 50;

    private final UserRepository userRepository;
    private final UserAvailabilitySlotRepository slotRepository;
    private final AppointmentRepository appointmentRepository;

    public List<AvailabilitySlotResponse> getMyAvailability() {
        User currentUser = getCurrentUser();
        return slotRepository.findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(currentUser.getId())
                .stream()
                .map(AvailabilitySlotResponse::fromEntity)
                .toList();
    }

    public List<AvailabilitySlotResponse> getUserWeeklyAvailability(UUID userId) {
        ensureUserExists(userId);
        return slotRepository.findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(userId)
                .stream()
                .map(AvailabilitySlotResponse::fromEntity)
                .toList();
    }

    @Transactional
    public List<AvailabilitySlotResponse> replaceMyAvailability(UpdateAvailabilityRequest req) {
        User currentUser = getCurrentUser();
        List<AvailabilitySlotRequest> incoming = req != null && req.getSlots() != null
                ? req.getSlots()
                : List.of();
        if (incoming.size() > MAX_SLOTS_PER_WEEK) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Tối đa " + MAX_SLOTS_PER_WEEK + " khung giờ rảnh mỗi tuần.");
        }

        for (AvailabilitySlotRequest slot : incoming) {
            if (slot == null || slot.getDayOfWeek() == null
                    || slot.getDayOfWeek() < 1 || slot.getDayOfWeek() > 7) {
                throw new AppException(ErrorCode.INVALID_REQUEST,
                        "Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ nhật).");
            }
            if (slot.getStartTime() == null || slot.getEndTime() == null
                    || !slot.getEndTime().isAfter(slot.getStartTime())) {
                throw new AppException(ErrorCode.INVALID_REQUEST,
                        "Giờ kết thúc phải sau giờ bắt đầu.");
            }
            long minutes = Duration.between(slot.getStartTime(), slot.getEndTime()).toMinutes();
            if (minutes < MIN_SLOT_DURATION_MINUTES) {
                throw new AppException(ErrorCode.INVALID_REQUEST,
                        "Mỗi khung giờ rảnh phải dài tối thiểu " + MIN_SLOT_DURATION_MINUTES + " phút.");
            }
        }

        Map<Integer, List<AvailabilitySlotRequest>> grouped = incoming.stream()
                .collect(Collectors.groupingBy(AvailabilitySlotRequest::getDayOfWeek));
        for (List<AvailabilitySlotRequest> daySlots : grouped.values()) {
            daySlots.sort(Comparator.comparing(AvailabilitySlotRequest::getStartTime));
            for (int i = 1; i < daySlots.size(); i++) {
                AvailabilitySlotRequest prev = daySlots.get(i - 1);
                AvailabilitySlotRequest curr = daySlots.get(i);
                if (curr.getStartTime().isBefore(prev.getEndTime())) {
                    throw new AppException(ErrorCode.INVALID_REQUEST,
                            "Các khung giờ rảnh trong cùng một ngày không được chồng chéo nhau.");
                }
            }
        }

        slotRepository.deleteByUser_Id(currentUser.getId());
        slotRepository.flush();

        List<UserAvailabilitySlot> toSave = incoming.stream()
                .sorted(Comparator.comparing(AvailabilitySlotRequest::getDayOfWeek)
                        .thenComparing(AvailabilitySlotRequest::getStartTime))
                .map(s -> UserAvailabilitySlot.builder()
                        .user(currentUser)
                        .dayOfWeek(s.getDayOfWeek())
                        .startTime(s.getStartTime())
                        .endTime(s.getEndTime())
                        .isActive(true)
                        .build())
                .toList();

        return slotRepository.saveAll(toSave).stream()
                .sorted(Comparator.comparing(UserAvailabilitySlot::getDayOfWeek)
                        .thenComparing(UserAvailabilitySlot::getStartTime))
                .map(AvailabilitySlotResponse::fromEntity)
                .toList();
    }

    public DayAvailabilityResponse getUserAvailabilityForDate(UUID userId, LocalDate date) {
        return getUserAvailabilityForDateAt(userId, date, LocalDateTime.now());
    }

    DayAvailabilityResponse getUserAvailabilityForDateAt(UUID userId, LocalDate date, LocalDateTime now) {
        ensureUserExists(userId);
        LocalDate targetDate = date != null ? date : now.toLocalDate();
        int dayOfWeek = targetDate.getDayOfWeek().getValue();

        boolean hasConfigured = slotRepository.existsByUser_IdAndIsActiveTrue(userId);
        List<TimeRangeDto> configuredRanges = slotRepository
                .findByUser_IdAndDayOfWeekAndIsActiveTrueOrderByStartTimeAsc(userId, dayOfWeek)
                .stream()
                .map(s -> TimeRangeDto.builder().startTime(s.getStartTime()).endTime(s.getEndTime()).build())
                .toList();

        List<Appointment> bookedAppointments = appointmentRepository.findBookedOnDate(
                userId, targetDate, AppointmentService.SCHEDULE_HOLDING_STATUSES);
        List<TimeRangeDto> bookedRanges = bookedAppointments.stream()
                .map(a -> TimeRangeDto.builder().startTime(a.getStartTime()).endTime(a.getEndTime()).build())
                .toList();

        List<TimeRangeDto> availableRanges = subtractBusyIntervals(
                configuredRanges, bookedRanges, targetDate, now, MIN_SLOT_DURATION_MINUTES);

        return DayAvailabilityResponse.builder()
                .userId(userId)
                .date(targetDate)
                .dayOfWeek(dayOfWeek)
                .hasConfiguredSchedule(hasConfigured)
                .configuredSlots(configuredRanges)
                .bookedSlots(bookedRanges)
                .availableSlots(availableRanges)
                .build();
    }

    public static List<TimeRangeDto> subtractBusyIntervals(
            List<TimeRangeDto> configured,
            List<TimeRangeDto> booked,
            LocalDate targetDate,
            LocalDateTime now,
            int minMinutes) {
        if (configured == null || configured.isEmpty() || targetDate.isBefore(now.toLocalDate())) {
            return List.of();
        }

        LocalTime earliestStart = targetDate.equals(now.toLocalDate())
                ? roundUpToNext15Minutes(now.toLocalTime())
                : null;

        List<TimeRangeDto> remaining = new ArrayList<>();
        for (TimeRangeDto slot : configured) {
            if (slot == null || slot.getStartTime() == null || slot.getEndTime() == null
                    || !slot.getEndTime().isAfter(slot.getStartTime())) {
                continue;
            }
            LocalTime start = slot.getStartTime();
            if (earliestStart != null) {
                if (earliestStart.equals(LocalTime.MAX) || !slot.getEndTime().isAfter(earliestStart)) {
                    continue;
                }
                if (start.isBefore(earliestStart)) {
                    start = earliestStart;
                }
            }
            if (Duration.between(start, slot.getEndTime()).toMinutes() >= minMinutes) {
                remaining.add(TimeRangeDto.builder().startTime(start).endTime(slot.getEndTime()).build());
            }
        }

        List<TimeRangeDto> sortedBusy = booked == null
                ? List.of()
                : booked.stream()
                        .filter(b -> b != null && b.getStartTime() != null && b.getEndTime() != null
                                && b.getEndTime().isAfter(b.getStartTime()))
                        .sorted(Comparator.comparing(TimeRangeDto::getStartTime))
                        .toList();

        for (TimeRangeDto busy : sortedBusy) {
            List<TimeRangeDto> next = new ArrayList<>();
            for (TimeRangeDto free : remaining) {
                boolean overlaps = busy.getStartTime().isBefore(free.getEndTime())
                        && busy.getEndTime().isAfter(free.getStartTime());
                if (!overlaps) {
                    next.add(free);
                    continue;
                }
                if (free.getStartTime().isBefore(busy.getStartTime())
                        && Duration.between(free.getStartTime(), busy.getStartTime()).toMinutes() >= minMinutes) {
                    next.add(TimeRangeDto.builder()
                            .startTime(free.getStartTime())
                            .endTime(busy.getStartTime())
                            .build());
                }
                if (busy.getEndTime().isBefore(free.getEndTime())
                        && Duration.between(busy.getEndTime(), free.getEndTime()).toMinutes() >= minMinutes) {
                    next.add(TimeRangeDto.builder()
                            .startTime(busy.getEndTime())
                            .endTime(free.getEndTime())
                            .build());
                }
            }
            remaining = next;
        }

        remaining.sort(Comparator.comparing(TimeRangeDto::getStartTime));
        return remaining;
    }

    private static LocalTime roundUpToNext15Minutes(LocalTime time) {
        int totalSeconds = time.toSecondOfDay();
        int step = 15 * 60;
        int rounded = ((totalSeconds + step - 1) / step) * step;
        if (rounded >= 24 * 60 * 60) {
            return LocalTime.MAX;
        }
        return LocalTime.ofSecondOfDay(rounded);
    }

    private User getCurrentUser() {
        String email = SecurityUtil.getCurrentUserEmail();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));
    }

    private void ensureUserExists(UUID userId) {
        if (!userRepository.existsById(userId)) {
            throw new AppException(ErrorCode.USER_NOT_FOUND);
        }
    }
}
