package com.hourlink.aimatching.service;

import com.hourlink.aimatching.dto.request.PredictCategoryRequest;
import com.hourlink.aimatching.dto.request.RecommendRequest;
import com.hourlink.aimatching.dto.response.AiRecommendationResponse;
import com.hourlink.aimatching.dto.response.PredictCategoryResponse;
import com.hourlink.aimatching.dto.response.RecommendResponse;
import com.hourlink.helprequest.entity.HelpRequest;
import com.hourlink.helprequest.repository.HelpRequestRepository;
import com.hourlink.skill.dto.response.SkillResponse;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.enums.SkillStatus;
import com.hourlink.skill.repository.SkillRepository;
import com.hourlink.user.dto.PublicProfileResponse;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;
import org.springframework.boot.web.client.RestTemplateBuilder;
import jakarta.annotation.PostConstruct;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AimatchingService {

    private final HelpRequestRepository helpRequestRepository;
    private final SkillRepository skillRepository;
    private final UserRepository userRepository;
    private final ScheduleOverlapService scheduleOverlapService;
    private final RestTemplateBuilder restTemplateBuilder;
    private RestTemplate restTemplate;

    @Value("${ai.service.url:http://127.0.0.1:8000}")
    private String aiServiceUrl;

    @PostConstruct
    public void init() {
        this.restTemplate = restTemplateBuilder.build();
    }

    public PredictCategoryResponse predictCategory(PredictCategoryRequest request) {
        String url = aiServiceUrl + "/api/ai/predict-category";
        try {
            return restTemplate.postForObject(url, request, PredictCategoryResponse.class);
        } catch (Exception e) {
            log.error("Lỗi khi gọi AI service predict category", e);
            throw new RuntimeException("Không thể gọi AI Service. Hãy chắc chắn server Python đang chạy.");
        }
    }

    public List<AiRecommendationResponse> recommendHelpers(UUID helpRequestId) {
        HelpRequest helpRequest = helpRequestRepository.findById(helpRequestId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy HelpRequest"));

        UUID requesterId = helpRequest.getRequester() != null ? helpRequest.getRequester().getId() : null;

        List<Skill> rawSkills = helpRequest.getCategory() != null
                ? skillRepository.findAllByCategory_Id(helpRequest.getCategory().getId())
                : skillRepository.findAll().stream().limit(100).collect(Collectors.toList());

        List<Skill> relevantSkills = rawSkills.stream()
                .filter(skill -> skill != null
                        && skill.getStatus() == SkillStatus.VISIBLE
                        && skill.getUser() != null
                        && !skill.getUser().isLocked()
                        && !skill.getUser().isDeleted()
                        && (skill.getCategory() == null || !skill.getCategory().isDeleted())
                        && (requesterId == null || !requesterId.equals(skill.getUser().getId())))
                .toList();

        if (relevantSkills.isEmpty()) {
            return List.of();
        }

        Set<UUID> helperUserIds = relevantSkills.stream()
                .map(skill -> skill.getUser().getId())
                .collect(Collectors.toSet());
        Map<UUID, ScheduleOverlapService.ScheduleOverlapResult> overlapByUser =
                scheduleOverlapService.evaluateForHelpers(
                        requesterId,
                        helpRequest.getDesiredTime(),
                        helpRequest.getDuration(),
                        helperUserIds);

        Map<UUID, Skill> skillById = new HashMap<>();
        List<RecommendRequest.HelperSkill> helperSkills = new ArrayList<>(relevantSkills.size());
        for (Skill skill : relevantSkills) {
            skillById.put(skill.getId(), skill);
            UUID helperId = skill.getUser().getId();
            ScheduleOverlapService.ScheduleOverlapResult overlap = overlapByUser.get(helperId);
            helperSkills.add(RecommendRequest.HelperSkill.builder()
                    .user_id(helperId)
                    .skill_id(skill.getId())
                    .skill_name(skill.getName())
                    .skill_description(skill.getDescription())
                    .free_time(skill.getFreeTime())
                    .reputation_score(skill.getUser().getReputationScore())
                    .schedule_overlap_ratio(overlap != null ? overlap.overlapRatio() : null)
                    .matched_time_slots(overlap != null && !overlap.matchedSlots().isEmpty()
                            ? overlap.matchedSlots() : null)
                    .schedule_match_reason(overlap != null ? overlap.reason() : null)
                    .build());
        }

        RecommendRequest pythonRequest = RecommendRequest.builder()
                .help_request_id(helpRequestId)
                .description(helpRequest.getDescription())
                .desired_time(helpRequest.getDesiredTime())
                .helpers(helperSkills)
                .build();

        String url = aiServiceUrl + "/api/ai/recommend";
        RecommendResponse pythonResponse;
        try {
            pythonResponse = restTemplate.postForObject(url, pythonRequest, RecommendResponse.class);
        } catch (org.springframework.web.client.HttpClientErrorException e) {
            log.error("Lỗi 422/400 từ AI service: {}", e.getResponseBodyAsString());
            throw new RuntimeException("Lỗi dữ liệu khi gọi AI Service.");
        } catch (Exception e) {
            log.error("Lỗi khi gọi AI service recommend", e);
            throw new RuntimeException("Không thể gọi AI Service. Hãy chắc chắn server Python đang chạy.");
        }

        if (pythonResponse == null || pythonResponse.getRecommendations() == null) {
            return new ArrayList<>();
        }

        return pythonResponse.getRecommendations().stream().map(rec -> {
            Skill skill = skillById.get(rec.getSkill_id());
            if (skill == null && rec.getSkill_id() != null) {
                skill = skillRepository.findById(rec.getSkill_id()).orElse(null);
            }
            User user = skill != null ? skill.getUser() : null;
            if (user == null && rec.getUser_id() != null) {
                user = userRepository.findById(rec.getUser_id()).orElse(null);
            }

            ScheduleOverlapService.ScheduleOverlapResult overlap = rec.getUser_id() != null
                    ? overlapByUser.get(rec.getUser_id()) : null;

            List<String> reasons = rec.getReasons() != null
                    ? new ArrayList<>(rec.getReasons())
                    : new ArrayList<>();
            if (overlap != null && overlap.reason() != null && !reasons.contains(overlap.reason())) {
                reasons.remove("Gợi ý mặc định.");
                int insertAt = reasons.isEmpty() ? 0 : 1;
                reasons.add(insertAt, overlap.reason());
            }

            PublicProfileResponse userProfile = user != null ? PublicProfileResponse.builder()
                    .id(user.getId())
                    .fullName(user.getFullName())
                    .avatarUrl(user.getAvatarUrl())
                    .reputationScore(user.getReputationScore())
                    .build() : null;

            SkillResponse skillResponse = skill != null ? SkillResponse.builder()
                    .id(skill.getId())
                    .name(skill.getName())
                    .build() : null;

            return AiRecommendationResponse.builder()
                    .helper(userProfile)
                    .skill(skillResponse)
                    .matchPercentage(rec.getMatch_percentage())
                    .reasons(reasons)
                    .scheduleOverlapRatio(overlap != null ? overlap.overlapRatio() : null)
                    .matchedTimeSlots(overlap != null ? overlap.matchedSlots() : List.of())
                    .matchedSlotCount(overlap != null ? overlap.matchedSlotCount() : 0)
                    .build();
        }).collect(Collectors.toList());
    }
}
