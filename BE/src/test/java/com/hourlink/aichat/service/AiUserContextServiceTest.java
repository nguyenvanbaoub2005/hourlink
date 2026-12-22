package com.hourlink.aichat.service;

import com.hourlink.aichat.dto.AiActionCard;
import com.hourlink.aichat.dto.AiUserContextSnapshot;
import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.skill.entity.Skill;
import com.hourlink.skill.entity.SkillCategory;
import com.hourlink.skill.enums.SessionFormat;
import com.hourlink.skill.enums.SkillLevel;
import com.hourlink.skill.enums.SkillStatus;
import com.hourlink.skill.repository.SkillRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserAvailabilitySlotRepository;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.repository.WalletRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiUserContextServiceTest {

    @Mock UserRepository userRepository;
    @Mock WalletRepository walletRepository;
    @Mock AppointmentRepository appointmentRepository;
    @Mock AssignmentRepository assignmentRepository;
    @Mock SkillRepository skillRepository;
    @Mock UserAvailabilitySlotRepository availabilitySlotRepository;

    AiUserContextService service;

    User learner;
    User mentorJp;
    User mentorJava;

    @BeforeEach
    void setUp() {
        service = new AiUserContextService(
                userRepository,
                walletRepository,
                appointmentRepository,
                assignmentRepository,
                skillRepository,
                availabilitySlotRepository
        );
        learner = user("learner@hourlink.vn", "0901112223", "Nguyễn Hữu Việt", 4.8, 5);
        mentorJp = user("mentor-jp@secret.vn", "0988777666", "Trần Nhật Linh", 4.9, 18);
        mentorJava = user("mentor-java@secret.vn", "0977666555", "Lê Văn Đức", 4.5, 8);
    }

    @Test
    void buildSnapshot_isolatesDataPerUserAndExcludesPrivateContactInfo() {
        Wallet wallet = Wallet.builder()
                .user(learner)
                .balance(4.5)
                .heldAmount(1.5)
                .totalEarned(8.0)
                .totalUsed(2.0)
                .build();

        Appointment apt = Appointment.builder()
                .provider(mentorJp)
                .receiver(learner)
                .title("Luyện hội thoại N3")
                .appointmentDate(LocalDate.now(AiUserContextService.BUSINESS_ZONE).plusDays(1))
                .startTime(LocalTime.of(19, 0))
                .endTime(LocalTime.of(20, 0))
                .meetingType(SessionFormat.ONLINE)
                .timeCreditAmount(1.5)
                .status(AppointmentStatus.CONFIRMED)
                .build();
        apt.setId(UUID.randomUUID());

        Assignment overdue = assignment(apt, mentorJp, learner, "Kanji tuần 1",
                AssignmentStatus.ASSIGNED, Instant.now().minus(1, ChronoUnit.DAYS), null);
        Assignment graded = assignment(apt, mentorJp, learner, "Nghe hiểu N3",
                AssignmentStatus.PASSED, Instant.now().minus(5, ChronoUnit.DAYS), new BigDecimal("8.50"));

        Skill jpSkill = skill(mentorJp, "Tiếng Nhật N3 giao tiếp", "Ngôn ngữ", "Luyện thi JLPT N3");

        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));
        when(walletRepository.findByUserId(learner.getId())).thenReturn(Optional.of(wallet));
        when(availabilitySlotRepository.findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(learner.getId()))
                .thenReturn(List.of());
        when(appointmentRepository.findUpcomingWithDetailsForUser(eq(learner.getId()), any(), any()))
                .thenReturn(List.of(apt));
        when(assignmentRepository.findAllWithDetailsByLearnerId(learner.getId()))
                .thenReturn(List.of(overdue, graded));
        when(assignmentRepository.findAllWithDetailsByMentorId(learner.getId()))
                .thenReturn(List.of());
        when(skillRepository.findVisiblePublicSkillsExcludingUser(learner.getId()))
                .thenReturn(List.of(jpSkill));

        AiUserContextSnapshot snapshot = service.buildSnapshot(learner.getEmail(), "gợi ý mentor tiếng nhật N3");
        assertNotNull(snapshot);
        assertEquals(learner.getId(), snapshot.userId());
        assertEquals(4.5, snapshot.walletBalance());
        assertEquals(1.5, snapshot.walletHeldAmount());
        assertEquals(1, snapshot.upcomingAppointments().size());
        assertEquals(1, snapshot.learnerTodoAssignments().size());
        assertTrue(snapshot.learnerTodoAssignments().get(0).overdue());
        assertEquals(1, snapshot.gradedLearnerAssignmentsCount());
        assertEquals(1, snapshot.passedLearnerAssignmentsCount());
        assertEquals(8.5, snapshot.learnerAvgScore());

        String prompt = service.formatPromptContext(snapshot);
        assertTrue(prompt.contains("4.5 TC"));
        assertTrue(prompt.contains("Kanji tuần 1"));
        assertTrue(prompt.contains("Trần Nhật Linh"));
        assertFalse(prompt.contains(learner.getEmail()));
        assertFalse(prompt.contains(learner.getPhone()));
        assertFalse(prompt.contains(mentorJp.getEmail()));
        assertFalse(prompt.contains(mentorJp.getPhone()));
    }

    @Test
    void buildSnapshot_matchesPublicSkillsByVietnameseKeywordsAndRanks() {
        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));
        when(walletRepository.findByUserId(learner.getId())).thenReturn(Optional.empty());
        when(availabilitySlotRepository.findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(learner.getId()))
                .thenReturn(List.of());
        when(appointmentRepository.findUpcomingWithDetailsForUser(eq(learner.getId()), any(), any()))
                .thenReturn(List.of());
        when(assignmentRepository.findAllWithDetailsByLearnerId(learner.getId())).thenReturn(List.of());
        when(assignmentRepository.findAllWithDetailsByMentorId(learner.getId())).thenReturn(List.of());
        when(skillRepository.findVisiblePublicSkillsExcludingUser(learner.getId())).thenReturn(List.of(
                skill(mentorJava, "Lập trình Java Spring Boot", "Công nghệ", "Backend REST API"),
                skill(mentorJp, "Tiếng Nhật N3", "Ngôn ngữ", "Giao tiếp kaiwa"),
                skill(user("m3@x.vn", "0900", "Mentor N3 Extra", 4.2, 3), "Luyện đọc N3", "Ngôn ngữ", "JLPT"),
                skill(user("m4@x.vn", "0901", "Mentor N3 Low", 3.5, 1), "Ngữ pháp N3", "Ngôn ngữ", "Cơ bản"),
                skill(user("m5@x.vn", "0902", "Mentor N3 Top", 5.0, 20), "Chinh phục N3", "Ngôn ngữ", "Luyện thi")
        ));

        AiUserContextSnapshot snapshot = service.buildSnapshot(learner.getEmail(), "tim mentor tieng nhat n3");

        assertNotNull(snapshot);
        assertEquals(3, snapshot.matchingSkills().size());
        assertTrue(snapshot.matchingSkills().stream().allMatch(AiUserContextSnapshot.SkillMatchItem::keywordMatched));
        assertFalse(snapshot.matchingSkills().stream().anyMatch(s -> s.skillName().contains("Java")));
        assertEquals("Trần Nhật Linh", snapshot.matchingSkills().get(0).mentorName());
    }

    @Test
    void buildActionCards_generatesRelevantCardsCappedAtThree() {
        UUID aptId = UUID.randomUUID();
        UUID assignId = UUID.randomUUID();
        UUID gradeId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();

        AiUserContextSnapshot snapshot = new AiUserContextSnapshot(
                learner.getId(),
                learner.getFullName(),
                "Hà Nội",
                4.8,
                5,
                6.0,
                1.0,
                10.0,
                3.0,
                4,
                List.of(new AiUserContextSnapshot.UpcomingAppointmentItem(
                        aptId, "Buổi N3", "LEARNER", mentorJp.getFullName(),
                        LocalDate.now().plusDays(1), LocalTime.of(19, 0), LocalTime.of(20, 0),
                        AppointmentStatus.CONFIRMED, "ONLINE", 1.0)),
                List.of(new AiUserContextSnapshot.AssignmentItem(
                        assignId, "Nộp bài Kanji", AssignmentStatus.ASSIGNED,
                        Instant.now().minus(2, ChronoUnit.HOURS), true,
                        mentorJp.getFullName(), "Tiếng Nhật N3", null)),
                List.of(new AiUserContextSnapshot.AssignmentItem(
                        gradeId, "Chấm bài Java", AssignmentStatus.SUBMITTED,
                        Instant.now().plus(1, ChronoUnit.DAYS), false,
                        "Học viên A", "Java", null)),
                2,
                2,
                8.25,
                List.of(new AiUserContextSnapshot.SkillMatchItem(
                        skillId, "Tiếng Nhật N3", "Ngôn ngữ", "INTERMEDIATE", "ONLINE",
                        mentorJp.getId(), mentorJp.getFullName(), 4.9, 18, "Hà Nội", true))
        );

        List<AiActionCard> overviewCards = service.buildActionCards(
                snapshot, "Tuần này tôi có lịch hẹn và bài tập nào cần làm?");
        assertEquals(3, overviewCards.size());
        assertEquals("/assignment/" + assignId, overviewCards.get(0).route());
        assertEquals("/assignment/" + gradeId, overviewCards.get(1).route());
        assertEquals("/appointment/" + aptId, overviewCards.get(2).route());

        List<AiActionCard> walletMentorCards = service.buildActionCards(
                snapshot, "Số dư Time Credit hiện tại và gợi ý mentor N3");
        assertTrue(walletMentorCards.stream().anyMatch(c -> "WALLET".equals(c.type())
                && "/profile/wallet".equals(c.route())));
        assertTrue(walletMentorCards.stream().anyMatch(c -> "MENTOR".equals(c.type())
                && "/profile/send-invitation".equals(c.route())
                && c.params() != null
                && mentorJp.getId().toString().equals(c.params().get("receiverId"))
                && skillId.toString().equals(c.params().get("skillId"))));
        assertTrue(walletMentorCards.size() <= 3);

        List<AiActionCard> analyticsCards = service.buildActionCards(
                snapshot, "Đánh giá tiến độ bài tập gần đây của tôi");
        assertTrue(analyticsCards.stream().anyMatch(c -> "ANALYTICS".equals(c.type())
                && "/profile/learning-analytics".equals(c.route())));
    }

    @Test
    void contextAwareFallback_answersPersonalQueriesFromRealSnapshot() {
        AiUserContextSnapshot snapshot = new AiUserContextSnapshot(
                learner.getId(),
                learner.getFullName(),
                "TP.HCM",
                4.8,
                5,
                3.5,
                1.0,
                7.0,
                2.5,
                2,
                List.of(new AiUserContextSnapshot.UpcomingAppointmentItem(
                        UUID.randomUUID(), "Ôn N3", "LEARNER", mentorJp.getFullName(),
                        LocalDate.now().plusDays(1), LocalTime.of(20, 0), LocalTime.of(21, 0),
                        AppointmentStatus.CONFIRMED, "ONLINE", 1.0)),
                List.of(new AiUserContextSnapshot.AssignmentItem(
                        UUID.randomUUID(), "Đọc hiểu bài 5", AssignmentStatus.ASSIGNED,
                        Instant.now().minus(1, ChronoUnit.HOURS), true,
                        mentorJp.getFullName(), "Tiếng Nhật N3", null)),
                List.of(),
                3,
                2,
                7.5,
                List.of(new AiUserContextSnapshot.SkillMatchItem(
                        UUID.randomUUID(), "Tiếng Nhật N3", "Ngôn ngữ", "INTERMEDIATE", "ONLINE",
                        mentorJp.getId(), mentorJp.getFullName(), 4.9, 18, "TP.HCM", true))
        );

        String overview = ContextAwareFallback.answer("Tuần này tình hình của tôi thế nào?", snapshot);
        assertTrue(overview.contains("3.5 TC"));
        assertTrue(overview.contains("Ôn N3"));
        assertTrue(overview.contains("Đọc hiểu bài 5"));

        String wallet = ContextAwareFallback.answer("Số dư ví hiện tại của tôi còn bao nhiêu?", snapshot);
        assertTrue(wallet.contains("3.5 TC"));
        assertTrue(wallet.contains("1 TC"));

        String progress = ContextAwareFallback.answer("Đánh giá tiến độ bài tập gần đây và nên làm bài nào trước?", snapshot);
        assertTrue(progress.contains("7.5/10"));
        assertTrue(progress.contains("Đọc hiểu bài 5"));

        String mentor = ContextAwareFallback.answer("Gợi ý mentor tiếng Nhật N3", snapshot);
        assertTrue(mentor.contains("Trần Nhật Linh"));

        String faq = ContextAwareFallback.answer("Làm sao để báo cáo người dùng?", snapshot);
        assertTrue(faq.contains("báo cáo"));
    }

    @Test
    void buildActionCards_ignoresCasualPhrasesMatchingOnlySkillDescription() {
        when(userRepository.findByEmail(learner.getEmail())).thenReturn(Optional.of(learner));
        when(walletRepository.findByUserId(learner.getId())).thenReturn(Optional.empty());
        when(availabilitySlotRepository.findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(learner.getId()))
                .thenReturn(List.of());
        when(appointmentRepository.findUpcomingWithDetailsForUser(eq(learner.getId()), any(), any()))
                .thenReturn(List.of());
        when(assignmentRepository.findAllWithDetailsByLearnerId(learner.getId())).thenReturn(List.of());
        when(assignmentRepository.findAllWithDetailsByMentorId(learner.getId())).thenReturn(List.of());
        when(skillRepository.findVisiblePublicSkillsExcludingUser(learner.getId())).thenReturn(List.of(
                skill(mentorJava, "Dạy lập trình ReactJS cơ bản", "Công nghệ",
                        "Nếu bạn mới bắt đầu học frontend thì sẽ được hướng dẫn từ đầu."),
                skill(mentorJp, "Tư vấn dinh dưỡng giảm cân", "Sức khỏe",
                        "Nếu muốn lên thực đơn an toàn sao cho bền vững.")
        ));

        AiUserContextSnapshot snapshot = service.buildSnapshot(learner.getEmail(), "nếu sao");
        assertNotNull(snapshot);
        assertTrue(snapshot.matchingSkills().isEmpty());
        assertTrue(service.buildActionCards(snapshot, "nếu sao").isEmpty());
    }

    private User user(String email, String phone, String fullName, double rep, int sessions) {
        User u = User.builder()
                .email(email)
                .phone(phone)
                .fullName(fullName)
                .passwordHash("hash")
                .reputationScore(rep)
                .completedSessions(sessions)
                .build();
        u.setId(UUID.randomUUID());
        return u;
    }

    private Skill skill(User owner, String name, String categoryName, String description) {
        SkillCategory cat = SkillCategory.builder().name(categoryName).build();
        cat.setId(UUID.randomUUID());
        Skill s = Skill.builder()
                .user(owner)
                .category(cat)
                .name(name)
                .description(description)
                .level(SkillLevel.INTERMEDIATE)
                .format(SessionFormat.ONLINE)
                .status(SkillStatus.VISIBLE)
                .build();
        s.setId(UUID.randomUUID());
        return s;
    }

    private Assignment assignment(
            Appointment apt,
            User mentor,
            User learner,
            String title,
            AssignmentStatus status,
            Instant dueAt,
            BigDecimal score
    ) {
        Assignment a = Assignment.builder()
                .appointment(apt)
                .mentor(mentor)
                .learner(learner)
                .title(title)
                .description("Mô tả " + title)
                .status(status)
                .dueAt(dueAt)
                .latestScore(score)
                .build();
        a.setId(UUID.randomUUID());
        return a;
    }
}
