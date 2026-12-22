package com.hourlink.aimatching.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.service.AppointmentService;
import com.hourlink.user.dto.TimeRangeDto;
import com.hourlink.user.entity.UserAvailabilitySlot;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.service.UserAvailabilityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * ScheduleOverlapService — Tính độ giao nhau lịch rảnh thật từ bảng `user_availability_slot`
 * (đã trừ các lịch hẹn đang giữ chỗ trong `appointment`) cho 7 ngày tới.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ScheduleOverlapService {

    public static final int MIN_OVERLAP_MINUTES = 30;
    private static final int LOOKAHEAD_DAYS = 7;
    private static final int MAX_PREVIEW_SLOTS = 3;
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private static final Pattern FLEXIBLE_PATTERN = Pattern.compile(
            "\\b(?:linh\\s*hoat|bat\\s*cu|moi\\s*luc|thoai\\s*mai|flexible|anytime)\\b");
    private static final List<DayRule> DAY_RULES = List.of(
            new DayRule(Pattern.compile("\\b(?:thu\\s*2|t\\s*2|monday)\\b"), Set.of(1)),
            new DayRule(Pattern.compile("\\b(?:thu\\s*3|t\\s*3|tuesday)\\b"), Set.of(2)),
            new DayRule(Pattern.compile("\\b(?:thu\\s*4|t\\s*4|wednesday)\\b"), Set.of(3)),
            new DayRule(Pattern.compile("\\b(?:thu\\s*5|t\\s*5|thursday|thurs)\\b"), Set.of(4)),
            new DayRule(Pattern.compile("\\b(?:thu\\s*6|t\\s*6|friday)\\b"), Set.of(5)),
            new DayRule(Pattern.compile("\\b(?:thu\\s*7|t\\s*7|saturday)\\b"), Set.of(6)),
            new DayRule(Pattern.compile("\\b(?:chu\\s*nhat|cn|sunday)\\b"), Set.of(7)),
            new DayRule(Pattern.compile("\\b(?:cuoi\\s*tuan|weekend)\\b"), Set.of(6, 7)),
            new DayRule(Pattern.compile("\\b(?:trong\\s*tuan|ngay\\s*thuong|weekday)\\b"), Set.of(1, 2, 3, 4, 5))
    );
    private static final List<PeriodRule> PERIOD_RULES = List.of(
            new PeriodRule(Pattern.compile("\\b(?:buoi\\s*)?sang\\b|\\bmorning\\b"), LocalTime.of(6, 0), LocalTime.of(12, 0)),
            new PeriodRule(Pattern.compile("\\b(?:buoi\\s*)?trua\\b|\\bnoon\\b"), LocalTime.of(11, 30), LocalTime.of(14, 0)),
            new PeriodRule(Pattern.compile("\\b(?:buoi\\s*)?chieu\\b|\\bafternoon\\b"), LocalTime.of(13, 0), LocalTime.of(18, 0)),
            new PeriodRule(Pattern.compile("\\b(?:buoi\\s*)?toi\\b|\\bevening\\b|\\bnight\\b"), LocalTime.of(18, 0), LocalTime.of(22, 30))
    );

    private final UserAvailabilitySlotRepository slotRepository;
    private final AppointmentRepository appointmentRepository;

    public record ScheduleOverlapResult(
            Double overlapRatio,
            List<String> matchedSlots,
            int matchedSlotCount,
            String reason,
            boolean usedStructuredSchedule
    ) {
        public static ScheduleOverlapResult notConfigured() {
            return new ScheduleOverlapResult(null, List.of(), 0, null, false);
        }

        public static ScheduleOverlapResult noOverlap() {
            return new ScheduleOverlapResult(0.0, List.of(), 0, null, true);
        }
    }

    private record DayRule(Pattern pattern, Set<Integer> days) {}
    private record PeriodRule(Pattern pattern, LocalTime start, LocalTime end) {}
    private record TimeHints(Set<Integer> days, List<TimeRangeDto> windows, boolean flexible) {
        boolean hasConstraint() {
            return !days.isEmpty() || !windows.isEmpty();
        }
    }

    public Map<UUID, ScheduleOverlapResult> evaluateForHelpers(
            UUID requesterId,
            String desiredTime,
            Integer requestedDurationMinutes,
            Collection<UUID> helperIds) {
        return evaluateForHelpersAt(requesterId, desiredTime, requestedDurationMinutes, helperIds, LocalDateTime.now());
    }

    Map<UUID, ScheduleOverlapResult> evaluateForHelpersAt(
            UUID requesterId,
            String desiredTime,
            Integer requestedDurationMinutes,
            Collection<UUID> helperIds,
            LocalDateTime now) {
        if (helperIds == null || helperIds.isEmpty()) {
            return Map.of();
        }

        Set<UUID> uniqueHelperIds = helperIds.stream()
                .filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (uniqueHelperIds.isEmpty()) {
            return Map.of();
        }

        Set<UUID> allUserIds = new LinkedHashSet<>(uniqueHelperIds);
        if (requesterId != null) {
            allUserIds.add(requesterId);
        }

        LocalDate today = now.toLocalDate();
        LocalDate endDate = today.plusDays(LOOKAHEAD_DAYS - 1);

        List<UserAvailabilitySlot> allSlots = slotRepository
                .findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(allUserIds);
        Map<UUID, List<UserAvailabilitySlot>> slotsByUser = allSlots.stream()
                .filter(s -> s.getUser() != null && s.getUser().getId() != null)
                .collect(Collectors.groupingBy(s -> s.getUser().getId()));

        List<Appointment> bookedAppointments = appointmentRepository.findBookedInDateRangeForUsers(
                allUserIds, today, endDate, AppointmentService.SCHEDULE_HOLDING_STATUSES);
        Map<UUID, Map<LocalDate, List<TimeRangeDto>>> busyByUserAndDate = buildBusyMap(bookedAppointments);

        Map<UUID, Map<LocalDate, List<TimeRangeDto>>> freeByUserAndDate = new HashMap<>();
        for (UUID userId : allUserIds) {
            List<UserAvailabilitySlot> userSlots = slotsByUser.getOrDefault(userId, List.of());
            if (userSlots.isEmpty()) {
                continue;
            }
            Map<Integer, List<TimeRangeDto>> configuredByDay = userSlots.stream()
                    .filter(s -> s.getDayOfWeek() != null && s.getStartTime() != null && s.getEndTime() != null)
                    .collect(Collectors.groupingBy(
                            UserAvailabilitySlot::getDayOfWeek,
                            Collectors.mapping(
                                    s -> TimeRangeDto.builder().startTime(s.getStartTime()).endTime(s.getEndTime()).build(),
                                    Collectors.toList())));
            Map<LocalDate, List<TimeRangeDto>> userBusy = busyByUserAndDate.getOrDefault(userId, Map.of());
            Map<LocalDate, List<TimeRangeDto>> userFree = new HashMap<>();
            for (int offset = 0; offset < LOOKAHEAD_DAYS; offset++) {
                LocalDate date = today.plusDays(offset);
                int isoDay = date.getDayOfWeek().getValue();
                List<TimeRangeDto> configured = configuredByDay.getOrDefault(isoDay, List.of());
                if (configured.isEmpty()) {
                    continue;
                }
                List<TimeRangeDto> free = UserAvailabilityService.subtractBusyIntervals(
                        configured,
                        userBusy.getOrDefault(date, List.of()),
                        date,
                        now,
                        MIN_OVERLAP_MINUTES);
                if (!free.isEmpty()) {
                    userFree.put(date, free);
                }
            }
            freeByUserAndDate.put(userId, userFree);
        }

        boolean requesterHasConfiguredSlots = requesterId != null
                && !slotsByUser.getOrDefault(requesterId, List.of()).isEmpty();
        Map<LocalDate, List<TimeRangeDto>> requesterFree = requesterId != null
                ? freeByUserAndDate.getOrDefault(requesterId, Map.of())
                : Map.of();

        int targetMinutes = (requestedDurationMinutes != null && requestedDurationMinutes >= MIN_OVERLAP_MINUTES)
                ? Math.min(180, requestedDurationMinutes)
                : 60;
        TimeHints desiredHints = parseTimeHints(desiredTime);

        Map<UUID, ScheduleOverlapResult> results = new HashMap<>();
        for (UUID helperId : uniqueHelperIds) {
            boolean helperHasConfiguredSlots = !slotsByUser.getOrDefault(helperId, List.of()).isEmpty();
            if (!helperHasConfiguredSlots) {
                // Case C: Mentor chưa cấu hình bảng lịch tuần -> fallback NLP an toàn ở Python AI
                results.put(helperId, ScheduleOverlapResult.notConfigured());
                continue;
            }

            Map<LocalDate, List<TimeRangeDto>> helperFree = freeByUserAndDate.getOrDefault(helperId, Map.of());
            if (requesterHasConfiguredSlots) {
                // Case A: Cả học viên và mentor đều có lịch tuần thật
                results.put(helperId, evaluateBothStructured(requesterFree, helperFree, today, targetMinutes));
            } else {
                // Case B: Chỉ mentor có lịch tuần thật -> giao với desiredTime của học viên
                results.put(helperId, evaluateHelperAgainstDesiredText(helperFree, desiredHints, today));
            }
        }
        return results;
    }

    private ScheduleOverlapResult evaluateBothStructured(
            Map<LocalDate, List<TimeRangeDto>> requesterFree,
            Map<LocalDate, List<TimeRangeDto>> helperFree,
            LocalDate today,
            int targetMinutes) {
        if (requesterFree.isEmpty() || helperFree.isEmpty()) {
            return ScheduleOverlapResult.noOverlap();
        }

        int learnerFreeDays = requesterFree.size();
        long learnerTotalFreeMinutes = 0;
        int overlapSlotCount = 0;
        long overlapMinutes = 0;
        List<String> previewSlots = new ArrayList<>();

        for (int offset = 0; offset < LOOKAHEAD_DAYS; offset++) {
            LocalDate date = today.plusDays(offset);
            List<TimeRangeDto> reqRanges = requesterFree.getOrDefault(date, List.of());
            for (TimeRangeDto r : reqRanges) {
                learnerTotalFreeMinutes += Duration.between(r.getStartTime(), r.getEndTime()).toMinutes();
            }
            List<TimeRangeDto> helpRanges = helperFree.getOrDefault(date, List.of());
            if (reqRanges.isEmpty() || helpRanges.isEmpty()) {
                continue;
            }

            List<TimeRangeDto> intersections = intersectRanges(reqRanges, helpRanges, MIN_OVERLAP_MINUTES);
            for (TimeRangeDto overlap : intersections) {
                overlapSlotCount++;
                overlapMinutes += Duration.between(overlap.getStartTime(), overlap.getEndTime()).toMinutes();
                if (previewSlots.size() < MAX_PREVIEW_SLOTS) {
                    previewSlots.add(formatSlotRange(
                            date.getDayOfWeek().getValue(), overlap.getStartTime(), overlap.getEndTime()));
                }
            }
        }

        if (overlapSlotCount == 0) {
            return ScheduleOverlapResult.noOverlap();
        }

        double slotDenom = Math.min(3.0, Math.max(1.0, learnerFreeDays));
        double slotFactor = Math.min(1.0, overlapSlotCount / slotDenom);
        double minDenom = Math.max(60.0, Math.min(learnerTotalFreeMinutes, targetMinutes * 2.0));
        double durationFactor = Math.min(1.0, overlapMinutes / minDenom);
        double ratio = round2(0.5 * slotFactor + 0.5 * durationFactor);

        String reason = overlapSlotCount <= MAX_PREVIEW_SLOTS
                ? "Trùng " + overlapSlotCount + " khung giờ rảnh: " + String.join(", ", previewSlots) + "."
                : "Trùng " + overlapSlotCount + " khung giờ rảnh (gồm " + String.join(", ", previewSlots) + "...).";

        return new ScheduleOverlapResult(ratio, previewSlots, overlapSlotCount, reason, true);
    }

    private ScheduleOverlapResult evaluateHelperAgainstDesiredText(
            Map<LocalDate, List<TimeRangeDto>> helperFree,
            TimeHints desiredHints,
            LocalDate today) {
        if (helperFree.isEmpty()) {
            return ScheduleOverlapResult.noOverlap();
        }

        boolean unconstrained = desiredHints.flexible() || !desiredHints.hasConstraint();
        List<TimeRangeDto> targetWindows = desiredHints.windows().isEmpty()
                ? List.of(TimeRangeDto.builder().startTime(LocalTime.of(0, 0)).endTime(LocalTime.of(23, 59)).build())
                : desiredHints.windows();

        int matchedCount = 0;
        List<String> previewSlots = new ArrayList<>();

        for (int offset = 0; offset < LOOKAHEAD_DAYS; offset++) {
            LocalDate date = today.plusDays(offset);
            int isoDay = date.getDayOfWeek().getValue();
            if (!unconstrained && !desiredHints.days().isEmpty() && !desiredHints.days().contains(isoDay)) {
                continue;
            }
            List<TimeRangeDto> helpRanges = helperFree.getOrDefault(date, List.of());
            if (helpRanges.isEmpty()) {
                continue;
            }
            List<TimeRangeDto> intersections = unconstrained
                    ? helpRanges
                    : intersectRanges(helpRanges, targetWindows, MIN_OVERLAP_MINUTES);
            for (TimeRangeDto match : intersections) {
                matchedCount++;
                if (previewSlots.size() < MAX_PREVIEW_SLOTS) {
                    previewSlots.add(formatSlotRange(isoDay, match.getStartTime(), match.getEndTime()));
                }
            }
        }

        if (matchedCount == 0) {
            return ScheduleOverlapResult.noOverlap();
        }

        double ratio = unconstrained
                ? 0.8
                : round2(Math.min(1.0, 0.5 + 0.25 * Math.min(2, matchedCount)));
        String reason = matchedCount <= MAX_PREVIEW_SLOTS
                ? "Mentor có " + matchedCount + " khung giờ trống phù hợp: " + String.join(", ", previewSlots) + "."
                : "Mentor có " + matchedCount + " khung giờ trống phù hợp (gồm " + String.join(", ", previewSlots) + "...).";

        return new ScheduleOverlapResult(ratio, previewSlots, matchedCount, reason, true);
    }

    private Map<UUID, Map<LocalDate, List<TimeRangeDto>>> buildBusyMap(List<Appointment> appointments) {
        Map<UUID, Map<LocalDate, List<TimeRangeDto>>> result = new HashMap<>();
        if (appointments == null) {
            return result;
        }
        for (Appointment appt : appointments) {
            if (appt == null || appt.getAppointmentDate() == null
                    || appt.getStartTime() == null || appt.getEndTime() == null
                    || !appt.getEndTime().isAfter(appt.getStartTime())) {
                continue;
            }
            TimeRangeDto range = TimeRangeDto.builder()
                    .startTime(appt.getStartTime())
                    .endTime(appt.getEndTime())
                    .build();
            if (appt.getProvider() != null && appt.getProvider().getId() != null) {
                result.computeIfAbsent(appt.getProvider().getId(), k -> new HashMap<>())
                        .computeIfAbsent(appt.getAppointmentDate(), k -> new ArrayList<>())
                        .add(range);
            }
            if (appt.getReceiver() != null && appt.getReceiver().getId() != null) {
                result.computeIfAbsent(appt.getReceiver().getId(), k -> new HashMap<>())
                        .computeIfAbsent(appt.getAppointmentDate(), k -> new ArrayList<>())
                        .add(range);
            }
        }
        return result;
    }

    static List<TimeRangeDto> intersectRanges(
            List<TimeRangeDto> first,
            List<TimeRangeDto> second,
            int minMinutes) {
        List<TimeRangeDto> intersections = new ArrayList<>();
        for (TimeRangeDto a : first) {
            for (TimeRangeDto b : second) {
                LocalTime start = a.getStartTime().isAfter(b.getStartTime()) ? a.getStartTime() : b.getStartTime();
                LocalTime end = a.getEndTime().isBefore(b.getEndTime()) ? a.getEndTime() : b.getEndTime();
                if (end.isAfter(start) && Duration.between(start, end).toMinutes() >= minMinutes) {
                    intersections.add(TimeRangeDto.builder().startTime(start).endTime(end).build());
                }
            }
        }
        intersections.sort(Comparator.comparing(TimeRangeDto::getStartTime));
        return intersections;
    }

    private TimeHints parseTimeHints(String text) {
        if (text == null || text.isBlank()) {
            return new TimeHints(Set.of(), List.of(), false);
        }
        String cleaned = stripAccents(text);
        boolean flexible = FLEXIBLE_PATTERN.matcher(cleaned).find();
        Set<Integer> days = new HashSet<>();
        for (DayRule rule : DAY_RULES) {
            if (rule.pattern().matcher(cleaned).find()) {
                days.addAll(rule.days());
            }
        }
        List<TimeRangeDto> windows = new ArrayList<>();
        for (PeriodRule rule : PERIOD_RULES) {
            if (rule.pattern().matcher(cleaned).find()) {
                windows.add(TimeRangeDto.builder().startTime(rule.start()).endTime(rule.end()).build());
            }
        }
        return new TimeHints(days, windows, flexible);
    }

    private static String stripAccents(String input) {
        String replaced = input.replace("đ", "d").replace("Đ", "D");
        String normalized = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return normalized.replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .trim();
    }

    public static String formatDayLabel(int dayOfWeek) {
        return dayOfWeek == 7 ? "CN" : "T" + (dayOfWeek + 1);
    }

    public static String formatSlotRange(int dayOfWeek, LocalTime start, LocalTime end) {
        return formatDayLabel(dayOfWeek) + " (" + TIME_FMT.format(start) + "–" + TIME_FMT.format(end) + ")";
    }

    private static double round2(double value) {
        return Math.round(Math.min(1.0, Math.max(0.0, value)) * 100.0) / 100.0;
    }
}
