package com.hourlink.aimatching.service;

import com.hourlink.aimatching.dto.request.RecommendRequest;
import com.hourlink.aimatching.dto.response.RecommendResponse;
import com.hourlink.helprequest.entity.HelpRequest;
import com.hourlink.helprequest.repository.HelpRequestRepository;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.entity.SkillCategory;
import com.hourlink.skill.enums.SkillStatus;
import com.hourlink.skill.repository.SkillRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AimatchingServiceTest {

    @Mock HelpRequestRepository helpRequestRepository;
    @Mock SkillRepository skillRepository;
    @Mock UserRepository userRepository;
    @Mock ScheduleOverlapService scheduleOverlapService;
    @Mock RestTemplateBuilder restTemplateBuilder;
    @Mock RestTemplate restTemplate;

    AimatchingService service;

    @BeforeEach
    void setUp() {
        when(restTemplateBuilder.build()).thenReturn(restTemplate);
        service = new AimatchingService(
                helpRequestRepository,
                skillRepository,
                userRepository,
                scheduleOverlapService,
                restTemplateBuilder);
        service.init();
        ReflectionTestUtils.setField(service, "aiServiceUrl", "http://ai.test:8000");
    }

    @Test
    void recommendHelpers_filtersInvalidSkillsSendsScheduleOverlapAndMapsResponse() {
        SkillCategory cat = SkillCategory.builder().name("Lập trình").build();
        cat.setId(UUID.randomUUID());

        User requester = user("req@hourlink.vn", "Học viên");
        User helper = user("mentor@hourlink.vn", "Mentor A");
        User locked = user("locked@hourlink.vn", "Locked");
        locked.setLocked(true);

        HelpRequest request = HelpRequest.builder()
                .title("Học Spring Boot")
                .description("Cần học Spring Boot REST API")
                .desiredTime("Tối T3")
                .duration(60)
                .category(cat)
                .requester(requester)
                .build();
        request.setId(UUID.randomUUID());

        Skill validSkill = skill("Spring Boot", helper, cat, SkillStatus.VISIBLE);
        Skill ownSkill = skill("Java", requester, cat, SkillStatus.VISIBLE);
        Skill hiddenSkill = skill("Hidden", helper, cat, SkillStatus.HIDDEN);
        Skill lockedSkill = skill("Kotlin", locked, cat, SkillStatus.VISIBLE);

        when(helpRequestRepository.findById(request.getId())).thenReturn(Optional.of(request));
        when(skillRepository.findAllByCategory_Id(cat.getId()))
                .thenReturn(List.of(validSkill, ownSkill, hiddenSkill, lockedSkill));

        var overlap = new ScheduleOverlapService.ScheduleOverlapResult(
                0.85,
                List.of("T3 (19:00–21:00)"),
                1,
                "Trùng 1 khung giờ rảnh: T3 (19:00–21:00).",
                true);
        when(scheduleOverlapService.evaluateForHelpers(
                eq(requester.getId()), eq("Tối T3"), eq(60), eq(java.util.Set.of(helper.getId()))))
                .thenReturn(Map.of(helper.getId(), overlap));

        RecommendResponse aiResponse = RecommendResponse.builder()
                .recommendations(List.of(RecommendResponse.Recommendation.builder()
                        .user_id(helper.getId())
                        .skill_id(validSkill.getId())
                        .match_percentage(88)
                        .reasons(List.of("Kỹ năng rất sát với yêu cầu (Độ khớp 85%)."))
                        .build()))
                .build();
        when(restTemplate.postForObject(
                eq("http://ai.test:8000/api/ai/recommend"),
                any(RecommendRequest.class),
                eq(RecommendResponse.class)))
                .thenReturn(aiResponse);

        var result = service.recommendHelpers(request.getId());

        ArgumentCaptor<RecommendRequest> captor = ArgumentCaptor.forClass(RecommendRequest.class);
        verify(restTemplate).postForObject(
                eq("http://ai.test:8000/api/ai/recommend"),
                captor.capture(),
                eq(RecommendResponse.class));

        RecommendRequest sent = captor.getValue();
        assertEquals(1, sent.getHelpers().size());
        assertEquals(0.85, sent.getHelpers().get(0).getSchedule_overlap_ratio());
        assertEquals(List.of("T3 (19:00–21:00)"), sent.getHelpers().get(0).getMatched_time_slots());

        assertEquals(1, result.size());
        assertEquals(88, result.get(0).getMatchPercentage());
        assertEquals(0.85, result.get(0).getScheduleOverlapRatio());
        assertEquals(List.of("T3 (19:00–21:00)"), result.get(0).getMatchedTimeSlots());
        assertEquals(1, result.get(0).getMatchedSlotCount());
        assertTrue(result.get(0).getReasons().contains("Trùng 1 khung giờ rảnh: T3 (19:00–21:00)."));
    }

    private User user(String email, String name) {
        User u = User.builder().email(email).fullName(name).passwordHash("h").reputationScore(4.8).build();
        u.setId(UUID.randomUUID());
        return u;
    }

    private Skill skill(String name, User owner, SkillCategory category, SkillStatus status) {
        Skill s = Skill.builder().name(name).user(owner).category(category).status(status).build();
        s.setId(UUID.randomUUID());
        return s;
    }
}
