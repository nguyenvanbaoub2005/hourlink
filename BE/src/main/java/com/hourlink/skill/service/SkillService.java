package com.hourlink.skill.service;

import com.hourlink.aimatching.service.ScheduleOverlapService;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.service.AppointmentService;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.common.util.SecurityUtil;
import com.hourlink.skill.dto.request.SkillRequest;
import com.hourlink.skill.dto.response.SkillResponse;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.entity.SkillCategory;
import com.hourlink.skill.enums.SkillStatus;
import com.hourlink.skill.repository.SkillCategoryRepository;
import com.hourlink.skill.repository.SkillRepository;
import com.hourlink.user.dto.TimeRangeDto;
import com.hourlink.user.entity.User;
import com.hourlink.user.entity.UserAvailabilitySlot;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.user.service.UserAvailabilityService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SkillService {
    private static final List<String> DEFAULT_CATEGORY_ORDER = List.of(
            "Lập trình", "Ngôn ngữ", "Thiết kế", "Kinh doanh",
            "Giáo dục", "Sức khỏe", "Nghệ thuật", "Khác"
    );

    private final SkillRepository skillRepository;
    private final SkillCategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final com.hourlink.skill.repository.SkillAttachmentRepository attachmentRepository;
    private final UserAvailabilitySlotRepository availabilitySlotRepository;
    private final AppointmentRepository appointmentRepository;

    /**
     * Các kỹ năng đang hiển thị của một người dùng — dùng cho hồ sơ công khai
     * khi xem thông tin người đang trò chuyện (chức năng 9.3 + 9.10).
     */
    public List<SkillResponse> getVisibleSkillsOfUser(UUID userId) {
        return skillRepository.findAllByUser_IdAndStatus(userId, SkillStatus.VISIBLE)
                .stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Transactional
    public SkillResponse createSkill(SkillRequest request) {
        String email = SecurityUtil.getCurrentUserEmail();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_FOUND));

        SkillCategory category = categoryRepository.findByIdAndIsDeletedFalse(request.getCategoryId())
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        Skill skill = Skill.builder()
                .name(request.getName())
                .description(request.getDescription())
                .level(request.getLevel())
                .format(request.getFormat())
                .duration(request.getDuration())
                .freeTime(request.getFreeTime())
                .region(request.getRegion())
                .category(category)
                .user(user)
                .status(SkillStatus.VISIBLE)
                .build();

        Skill saved = skillRepository.save(skill);
        return mapToResponse(saved);
    }

    public List<SkillResponse> getMySkills() {
        String email = SecurityUtil.getCurrentUserEmail();
        List<Skill> skills = skillRepository.findAllByUser_Email(email);
        return skills.stream()
                .filter(s -> s.getStatus() != SkillStatus.DELETED)
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public SkillResponse updateSkill(UUID skillId, SkillRequest request) {
        String email = SecurityUtil.getCurrentUserEmail();
        Skill skill = skillRepository.findById(skillId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        if (!skill.getUser().getEmail().equals(email)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }

        SkillCategory category = categoryRepository.findByIdAndIsDeletedFalse(request.getCategoryId())
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        skill.setName(request.getName());
        skill.setDescription(request.getDescription());
        skill.setLevel(request.getLevel());
        skill.setFormat(request.getFormat());
        skill.setDuration(request.getDuration());
        skill.setFreeTime(request.getFreeTime());
        skill.setRegion(request.getRegion());
        skill.setCategory(category);

        return mapToResponse(skillRepository.save(skill));
    }

    @Transactional
    public SkillResponse toggleSkillVisibility(UUID skillId) {
        String email = SecurityUtil.getCurrentUserEmail();
        Skill skill = skillRepository.findById(skillId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        if (!skill.getUser().getEmail().equals(email)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }

        skill.setStatus(skill.getStatus() == SkillStatus.VISIBLE ? SkillStatus.HIDDEN : SkillStatus.VISIBLE);
        return mapToResponse(skillRepository.save(skill));
    }

    public List<com.hourlink.skill.dto.response.SkillCategoryResponse> getCategories() {
        String currentEmail = SecurityUtil.getCurrentUserEmailOrNull();
        UUID currentUserId = currentEmail == null
                ? null
                : userRepository.findByEmail(currentEmail).map(User::getId).orElse(null);
        Map<UUID, SkillRepository.CategoryStatsProjection> statsByCategory =
                skillRepository.summarizeVisibleCategories(currentUserId).stream()
                        .collect(Collectors.toMap(
                                SkillRepository.CategoryStatsProjection::getCategoryId,
                                Function.identity()));

        return categoryRepository.findAllByIsDeletedFalse().stream()
                .sorted(Comparator
                        .comparingInt((SkillCategory category) -> categoryOrder(category.getName()))
                        .thenComparing(SkillCategory::getName, String.CASE_INSENSITIVE_ORDER))
                .map(c -> {
                    SkillRepository.CategoryStatsProjection stats = statsByCategory.get(c.getId());
                    return com.hourlink.skill.dto.response.SkillCategoryResponse.builder()
                            .id(c.getId())
                            .name(c.getName())
                            .description(c.getDescription())
                            .supporterCount(stats == null ? 0 : stats.getSupporterCount())
                            .skillCount(stats == null ? 0 : stats.getSkillCount())
                            .build();
                })
                .collect(Collectors.toList());
    }

    /**
     * Giữ thứ tự quen thuộc của các danh mục mặc định, chèn danh mục do admin
     * tạo ngay trước "Khác" và sắp xếp các danh mục động theo tên.
     */
    private int categoryOrder(String categoryName) {
        int defaultIndex = DEFAULT_CATEGORY_ORDER.indexOf(categoryName);
        int otherIndex = DEFAULT_CATEGORY_ORDER.size() - 1;
        if (defaultIndex >= 0 && defaultIndex < otherIndex) {
            return defaultIndex;
        }
        if ("Khác".equals(categoryName)) {
            return otherIndex + 1;
        }
        return otherIndex;
    }

    @Transactional
    public void deleteSkill(UUID skillId) {
        String email = SecurityUtil.getCurrentUserEmail();
        Skill skill = skillRepository.findById(skillId)
                .orElseThrow(() -> new AppException(ErrorCode.NOT_FOUND));

        if (!skill.getUser().getEmail().equals(email)) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }

        boolean hasSessionHistory = skill.getUser().getCompletedSessions() > 0;

        if (hasSessionHistory) {
            skill.setStatus(SkillStatus.DELETED);
            skillRepository.save(skill);
        } else {
            attachmentRepository.deleteAllBySkill_Id(skillId);
            skillRepository.delete(skill);
        }
    }

    public List<SkillResponse> searchSkills(String keyword, UUID categoryId, com.hourlink.skill.enums.SessionFormat format, String region) {
        return searchSkills(keyword, categoryId, format, region, null);
    }

    public List<SkillResponse> searchSkills(
            String keyword,
            UUID categoryId,
            com.hourlink.skill.enums.SessionFormat format,
            String region,
            Integer availableDayOfWeek) {
        return searchSkillsAt(keyword, categoryId, format, region, availableDayOfWeek, LocalDateTime.now());
    }

    List<SkillResponse> searchSkillsAt(
            String keyword,
            UUID categoryId,
            com.hourlink.skill.enums.SessionFormat format,
            String region,
            Integer availableDayOfWeek,
            LocalDateTime now) {
        if (availableDayOfWeek != null && (availableDayOfWeek < 1 || availableDayOfWeek > 7)) {
            throw new AppException(ErrorCode.INVALID_REQUEST,
                    "Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ nhật).");
        }

        String currentEmail = SecurityUtil.getCurrentUserEmailOrNull();
        List<Skill> filtered = skillRepository.findAllByStatus(SkillStatus.VISIBLE).stream()
                .filter(s -> {
                    if (s.getUser() == null || s.getUser().isLocked() || s.getUser().isDeleted()) {
                        return false;
                    }
                    if (s.getCategory() == null || s.getCategory().isDeleted()) {
                        return false;
                    }
                    if (currentEmail != null && currentEmail.equals(s.getUser().getEmail())) {
                        return false;
                    }
                    if (keyword != null && !keyword.trim().isEmpty()) {
                        String kw = keyword.trim().toLowerCase();
                        boolean matchName = s.getName() != null && s.getName().toLowerCase().contains(kw);
                        boolean matchDesc = s.getDescription() != null && s.getDescription().toLowerCase().contains(kw);
                        boolean matchUser = s.getUser().getFullName() != null && s.getUser().getFullName().toLowerCase().contains(kw);
                        boolean matchCat = s.getCategory().getName() != null && s.getCategory().getName().toLowerCase().contains(kw);
                        if (!matchName && !matchDesc && !matchUser && !matchCat) return false;
                    }
                    if (categoryId != null && !s.getCategory().getId().equals(categoryId)) {
                        return false;
                    }
                    if (format != null && s.getFormat() != format) {
                        return false;
                    }
                    if (region != null && !region.trim().isEmpty()) {
                        String reg = region.trim().toLowerCase();
                        boolean matchSkillReg = s.getRegion() != null && s.getRegion().toLowerCase().contains(reg);
                        boolean matchUserReg = s.getUser().getRegion() != null && s.getUser().getRegion().toLowerCase().contains(reg);
                        if (!matchSkillReg && !matchUserReg) return false;
                    }
                    return true;
                })
                .toList();

        if (filtered.isEmpty()) {
            return List.of();
        }

        Set<UUID> userIds = filtered.stream()
                .map(s -> s.getUser().getId())
                .collect(Collectors.toSet());
        List<UserAvailabilitySlot> allSlots = availabilitySlotRepository
                .findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(userIds);
        Map<UUID, List<UserAvailabilitySlot>> slotsByUser = allSlots.stream()
                .filter(slot -> slot.getUser() != null && slot.getUser().getId() != null)
                .collect(Collectors.groupingBy(slot -> slot.getUser().getId()));

        if (availableDayOfWeek != null) {
            LocalDate targetDate = findNextDateForIsoDay(now.toLocalDate(), availableDayOfWeek);
            List<Appointment> booked = appointmentRepository.findBookedInDateRangeForUsers(
                    userIds, targetDate, targetDate, AppointmentService.SCHEDULE_HOLDING_STATUSES);
            Map<UUID, List<TimeRangeDto>> busyByUser = new HashMap<>();
            for (Appointment appt : booked) {
                if (appt == null || appt.getStartTime() == null || appt.getEndTime() == null
                        || !appt.getEndTime().isAfter(appt.getStartTime())) {
                    continue;
                }
                TimeRangeDto range = TimeRangeDto.builder()
                        .startTime(appt.getStartTime())
                        .endTime(appt.getEndTime())
                        .build();
                if (appt.getProvider() != null && appt.getProvider().getId() != null) {
                    busyByUser.computeIfAbsent(appt.getProvider().getId(), k -> new ArrayList<>()).add(range);
                }
                if (appt.getReceiver() != null && appt.getReceiver().getId() != null) {
                    busyByUser.computeIfAbsent(appt.getReceiver().getId(), k -> new ArrayList<>()).add(range);
                }
            }

            Set<UUID> freeUserIds = new HashSet<>();
            for (UUID userId : userIds) {
                List<TimeRangeDto> configuredOnDay = slotsByUser.getOrDefault(userId, List.of()).stream()
                        .filter(slot -> availableDayOfWeek.equals(slot.getDayOfWeek())
                                && slot.getStartTime() != null && slot.getEndTime() != null)
                        .map(slot -> TimeRangeDto.builder()
                                .startTime(slot.getStartTime())
                                .endTime(slot.getEndTime())
                                .build())
                        .toList();
                if (configuredOnDay.isEmpty()) {
                    continue;
                }
                List<TimeRangeDto> available = UserAvailabilityService.subtractBusyIntervals(
                        configuredOnDay,
                        busyByUser.getOrDefault(userId, List.of()),
                        targetDate,
                        now,
                        ScheduleOverlapService.MIN_OVERLAP_MINUTES);
                if (!available.isEmpty()) {
                    freeUserIds.add(userId);
                }
            }

            filtered = filtered.stream()
                    .filter(s -> freeUserIds.contains(s.getUser().getId()))
                    .toList();
        }

        return filtered.stream()
                .map(s -> mapToResponse(s, slotsByUser.getOrDefault(s.getUser().getId(), List.of())))
                .collect(Collectors.toList());
    }

    private LocalDate findNextDateForIsoDay(LocalDate startDate, int targetIsoDay) {
        int delta = (targetIsoDay - startDate.getDayOfWeek().getValue() + 7) % 7;
        return startDate.plusDays(delta);
    }

    private SkillResponse mapToResponse(Skill skill) {
        return mapToResponse(skill, List.of());
    }

    private SkillResponse mapToResponse(Skill skill, List<UserAvailabilitySlot> userSlots) {
        List<Integer> availableDays = userSlots.stream()
                .map(UserAvailabilitySlot::getDayOfWeek)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();

        String availabilitySummary = null;
        if (!userSlots.isEmpty()) {
            List<UserAvailabilitySlot> sorted = userSlots.stream()
                    .filter(s -> s.getDayOfWeek() != null && s.getStartTime() != null && s.getEndTime() != null)
                    .sorted(Comparator.comparing(UserAvailabilitySlot::getDayOfWeek)
                            .thenComparing(UserAvailabilitySlot::getStartTime))
                    .toList();
            if (!sorted.isEmpty()) {
                List<String> preview = sorted.stream()
                        .limit(3)
                        .map(s -> ScheduleOverlapService.formatSlotRange(
                                s.getDayOfWeek(), s.getStartTime(), s.getEndTime()))
                        .toList();
                availabilitySummary = String.join(", ", preview) + (sorted.size() > 3 ? "..." : "");
            }
        }

        return SkillResponse.builder()
                .id(skill.getId())
                .name(skill.getName())
                .description(skill.getDescription())
                .level(skill.getLevel())
                .format(skill.getFormat())
                .duration(skill.getDuration())
                .freeTime(skill.getFreeTime())
                .region(skill.getRegion())
                .status(skill.getStatus())
                .categoryId(skill.getCategory() != null ? skill.getCategory().getId() : null)
                .categoryName(skill.getCategory() != null ? skill.getCategory().getName() : null)
                .userId(skill.getUser().getId())
                .userFullName(skill.getUser().getFullName())
                .userAvatarUrl(skill.getUser().getAvatarUrl())
                .userReputationScore(skill.getUser().getReputationScore())
                .userCompletedSessions(skill.getUser().getCompletedSessions())
                .userRegion(skill.getUser().getRegion())
                .userOccupation(skill.getUser().getOccupation())
                .availableDays(availableDays)
                .availabilitySummary(availabilitySummary)
                .createdAt(skill.getCreatedAt())
                .updatedAt(skill.getUpdatedAt())
                .build();
    }
}
