package com.hourlink.gamification.service;

import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.appointment.repository.AppointmentRepository.AppointmentLeaderboardRow;
import com.hourlink.assignment.repository.AssignmentRepository;
import com.hourlink.assignment.repository.AssignmentRepository.LearnerAssignmentLeaderboardRow;
import com.hourlink.assignment.repository.AssignmentSubmissionRepository;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.community.repository.ActivityParticipantRepository;
import com.hourlink.community.repository.ActivityParticipantRepository.VolunteerLeaderboardRow;
import com.hourlink.gamification.dto.response.ClaimQuestResponse;
import com.hourlink.gamification.dto.response.GamificationSummaryResponse;
import com.hourlink.gamification.dto.response.LeaderboardResponse;
import com.hourlink.gamification.entity.UserQuestClaim;
import com.hourlink.gamification.enums.LeaderboardPeriod;
import com.hourlink.gamification.enums.LeaderboardType;
import com.hourlink.gamification.enums.QuestCode;
import com.hourlink.gamification.repository.UserQuestClaimRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.wallet.entity.Wallet;
import com.hourlink.wallet.entity.WalletTransaction;
import com.hourlink.wallet.enums.WalletTxType;
import com.hourlink.wallet.repository.WalletRepository;
import com.hourlink.wallet.repository.WalletTransactionRepository;
import com.hourlink.wallet.service.WalletService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GamificationServiceTest {

    @Mock UserRepository userRepository;
    @Mock AppointmentRepository appointmentRepository;
    @Mock AssignmentRepository assignmentRepository;
    @Mock AssignmentSubmissionRepository submissionRepository;
    @Mock ActivityParticipantRepository participantRepository;
    @Mock UserQuestClaimRepository claimRepository;
    @Mock WalletRepository walletRepository;
    @Mock WalletTransactionRepository walletTransactionRepository;

    WalletService walletService;
    GamificationService service;
    User currentUser;

    @BeforeEach
    void setUp() {
        walletService = new WalletService(walletRepository, walletTransactionRepository, userRepository);
        service = new GamificationService(
                userRepository,
                appointmentRepository,
                assignmentRepository,
                submissionRepository,
                participantRepository,
                claimRepository,
                walletService
        );
        currentUser = User.builder()
                .email("viet@hourlink.vn")
                .fullName("Nguyễn Hữu Việt")
                .passwordHash("hash")
                .reputationScore(4.9)
                .build();
        currentUser.setId(UUID.randomUUID());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void computeStreakStats_handlesCurrentWeekGracePeriodGapsAndYearBoundary() {
        // Year transition: 2026-12-21, 2026-12-28 -> 2027-01-04 (3 consecutive weeks!)
        LocalDate currentMonday = LocalDate.of(2027, 1, 4);
        Set<LocalDate> active = Set.of(
                LocalDate.of(2026, 11, 2),
                LocalDate.of(2026, 11, 9),
                LocalDate.of(2026, 11, 16),
                LocalDate.of(2026, 11, 23), // 4-week longest run
                LocalDate.of(2026, 12, 21),
                LocalDate.of(2026, 12, 28),
                LocalDate.of(2027, 1, 4)
        );
        GamificationService.StreakStats stats = GamificationService.computeStreakStats(active, currentMonday);
        assertEquals(3, stats.currentStreakWeeks());
        assertEquals(4, stats.longestStreakWeeks());
        assertTrue(stats.activeThisWeek());
        assertEquals(7, stats.activeWeeksCount());

        // Grace period: inactive this week, active last week + week before => still 2
        Set<LocalDate> grace = Set.of(
                LocalDate.of(2026, 12, 21),
                LocalDate.of(2026, 12, 28)
        );
        GamificationService.StreakStats graceStats = GamificationService.computeStreakStats(grace, currentMonday);
        assertEquals(2, graceStats.currentStreakWeeks());
        assertFalse(graceStats.activeThisWeek());

        // Broken streak: last active 2 weeks ago => current = 0
        Set<LocalDate> broken = Set.of(LocalDate.of(2026, 12, 21));
        GamificationService.StreakStats brokenStats = GamificationService.computeStreakStats(broken, currentMonday);
        assertEquals(0, brokenStats.currentStreakWeeks());
        assertEquals(1, brokenStats.longestStreakWeeks());
    }

    @Test
    void getMySummary_computesWeeklyQuestsFromRealActivityAndClaimState() {
        authenticate(currentUser);
        LocalDate today = LocalDate.now(GamificationService.BUSINESS_ZONE);
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String periodKey = GamificationService.formatIsoWeekKey(weekStart);
        Instant insideWeek = weekStart.atStartOfDay(GamificationService.BUSINESS_ZONE).toInstant().plusSeconds(3600);

        when(appointmentRepository.findCompletedDatesByUserId(currentUser.getId()))
                .thenReturn(List.of(weekStart, weekStart.minusWeeks(1)));
        when(submissionRepository.findOnTimeSubmittedAtByLearnerId(currentUser.getId()))
                .thenReturn(List.of(insideWeek));
        when(assignmentRepository.findPassedOrGradedTimestampsByLearnerId(currentUser.getId()))
                .thenReturn(List.of());
        when(participantRepository.findConfirmedTimestampsByUserId(currentUser.getId()))
                .thenReturn(List.of());
        when(claimRepository.findByUser_IdAndPeriodKey(currentUser.getId(), periodKey))
                .thenReturn(List.of(UserQuestClaim.builder()
                        .user(currentUser)
                        .questCode(QuestCode.COMPLETE_SESSION.name())
                        .periodKey(periodKey)
                        .rewardTc(0.5)
                        .claimedAt(Instant.now())
                        .build()));

        GamificationSummaryResponse summary = service.getMySummary();

        assertEquals(periodKey, summary.periodKey());
        assertEquals(2, summary.currentStreakWeeks());
        assertTrue(summary.activeThisWeek());
        assertEquals(2, summary.completedQuestsCount());
        assertEquals(0.5, summary.earnedQuestTcThisWeek());
        assertEquals(1.5, summary.maxQuestTcThisWeek());
        assertTrue(summary.quests().get(0).claimed());
        assertTrue(summary.quests().get(1).completed());
        assertFalse(summary.quests().get(1).claimed());
        assertFalse(summary.quests().get(2).completed());
    }

    @Test
    void claimQuest_completedQuest_awardsBonusPreservesWalletInvariantAndIsIdempotent() {
        authenticate(currentUser);
        LocalDate today = LocalDate.now(GamificationService.BUSINESS_ZONE);
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String periodKey = GamificationService.formatIsoWeekKey(weekStart);

        Wallet wallet = Wallet.builder()
                .user(currentUser)
                .balance(4.0)
                .heldAmount(1.0)
                .totalEarned(6.0)
                .totalUsed(1.0)
                .build();
        wallet.setId(UUID.randomUUID());

        when(appointmentRepository.findCompletedDatesByUserId(currentUser.getId()))
                .thenReturn(List.of(weekStart));
        when(submissionRepository.findOnTimeSubmittedAtByLearnerId(currentUser.getId())).thenReturn(List.of());
        when(assignmentRepository.findPassedOrGradedTimestampsByLearnerId(currentUser.getId())).thenReturn(List.of());
        when(participantRepository.findConfirmedTimestampsByUserId(currentUser.getId())).thenReturn(List.of());

        when(claimRepository.findByUser_IdAndQuestCodeAndPeriodKey(
                currentUser.getId(), QuestCode.COMPLETE_SESSION.name(), periodKey))
                .thenReturn(Optional.empty());
        when(claimRepository.saveAndFlush(any(UserQuestClaim.class))).thenAnswer(inv -> {
            UserQuestClaim c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            return c;
        });
        when(claimRepository.findByUser_IdAndPeriodKey(currentUser.getId(), periodKey))
                .thenReturn(List.of());
        when(walletRepository.findByUserIdForUpdate(currentUser.getId())).thenReturn(Optional.of(wallet));
        when(walletTransactionRepository.existsByIdempotencyKey(any())).thenReturn(false);
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletTransactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ClaimQuestResponse res = service.claimQuest("COMPLETE_SESSION");

        assertTrue(res.newlyClaimed());
        assertEquals(0.5, res.rewardTc());
        assertEquals(4.5, res.newWalletBalance());
        assertEquals(6.5, wallet.getTotalEarned());
        assertEquals(wallet.getTotalEarned() - wallet.getTotalUsed(),
                wallet.getBalance() + wallet.getHeldAmount(), 0.0001);

        ArgumentCaptor<WalletTransaction> txCaptor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(walletTransactionRepository).save(txCaptor.capture());
        assertEquals(WalletTxType.BONUS, txCaptor.getValue().getType());
        assertEquals("WEEKLY_QUEST", txCaptor.getValue().getReferenceType());
        assertEquals("QUEST_BONUS:" + currentUser.getId() + ":COMPLETE_SESSION:" + periodKey,
                txCaptor.getValue().getIdempotencyKey());

        // Second claim is idempotent and does NOT credit wallet again
        when(claimRepository.findByUser_IdAndQuestCodeAndPeriodKey(
                currentUser.getId(), QuestCode.COMPLETE_SESSION.name(), periodKey))
                .thenReturn(Optional.of(UserQuestClaim.builder()
                        .user(currentUser)
                        .questCode(QuestCode.COMPLETE_SESSION.name())
                        .periodKey(periodKey)
                        .rewardTc(0.5)
                        .claimedAt(Instant.now())
                        .build()));
        when(walletRepository.findByUserId(currentUser.getId())).thenReturn(Optional.of(wallet));

        ClaimQuestResponse duplicate = service.claimQuest("COMPLETE_SESSION");
        assertFalse(duplicate.newlyClaimed());
        assertEquals(4.5, duplicate.newWalletBalance());
        verify(walletTransactionRepository, times(1)).save(any());
    }

    @Test
    void claimQuest_incompleteQuest_throwsInvalidRequest() {
        authenticate(currentUser);
        when(appointmentRepository.findCompletedDatesByUserId(currentUser.getId())).thenReturn(List.of());
        when(submissionRepository.findOnTimeSubmittedAtByLearnerId(currentUser.getId())).thenReturn(List.of());
        when(assignmentRepository.findPassedOrGradedTimestampsByLearnerId(currentUser.getId())).thenReturn(List.of());
        when(participantRepository.findConfirmedTimestampsByUserId(currentUser.getId())).thenReturn(List.of());
        when(claimRepository.findByUser_IdAndQuestCodeAndPeriodKey(any(), any(), any())).thenReturn(Optional.empty());
        when(claimRepository.findByUser_IdAndPeriodKey(any(), any())).thenReturn(List.of());

        AppException ex = assertThrows(AppException.class, () -> service.claimQuest("JOIN_COMMUNITY_ACTIVITY"));
        assertEquals(ErrorCode.INVALID_REQUEST, ex.getErrorCode());
        verify(walletRepository, never()).save(any());
    }

    @Test
    void getLeaderboard_ranksMentorsLearnersAndVolunteers() {
        authenticate(currentUser);
        UUID otherId = UUID.randomUUID();

        AppointmentLeaderboardRow mentorRow = new AppointmentLeaderboardRow() {
            public UUID getUserId() { return otherId; }
            public String getFullName() { return "Trần Minh Anh"; }
            public String getAvatarUrl() { return null; }
            public String getRegion() { return "Hà Nội"; }
            public Double getReputationScore() { return 4.9; }
            public Long getSessionCount() { return 8L; }
            public Double getTotalHours() { return 12.5; }
        };
        when(appointmentRepository.findMentorLeaderboard(any(), any())).thenReturn(List.of(mentorRow));

        LeaderboardResponse mentors = service.getLeaderboard(LeaderboardPeriod.MONTH, LeaderboardType.MENTOR);
        assertEquals(1, mentors.entries().size());
        assertEquals("8 buổi", mentors.entries().get(0).metricLabel());
        assertEquals("12.5 giờ dạy", mentors.entries().get(0).secondaryLabel());
        assertNull(mentors.currentUserEntry());

        AppointmentLeaderboardRow learnerApt = new AppointmentLeaderboardRow() {
            public UUID getUserId() { return currentUser.getId(); }
            public String getFullName() { return currentUser.getFullName(); }
            public String getAvatarUrl() { return null; }
            public String getRegion() { return "TP.HCM"; }
            public Double getReputationScore() { return 4.9; }
            public Long getSessionCount() { return 2L; }
            public Double getTotalHours() { return 2.0; }
        };
        LearnerAssignmentLeaderboardRow learnerAssign = new LearnerAssignmentLeaderboardRow() {
            public UUID getUserId() { return currentUser.getId(); }
            public String getFullName() { return currentUser.getFullName(); }
            public String getAvatarUrl() { return null; }
            public String getRegion() { return "TP.HCM"; }
            public Double getReputationScore() { return 4.9; }
            public Long getPassedCount() { return 3L; }
            public Double getAvgScore() { return 8.75; }
        };
        LearnerAssignmentLeaderboardRow strongerLearner = new LearnerAssignmentLeaderboardRow() {
            public UUID getUserId() { return otherId; }
            public String getFullName() { return "Lê Bảo Trâm"; }
            public String getAvatarUrl() { return null; }
            public String getRegion() { return "Đà Nẵng"; }
            public Double getReputationScore() { return 4.7; }
            public Long getPassedCount() { return 5L; }
            public Double getAvgScore() { return 9.2; }
        };
        when(appointmentRepository.findLearnerAppointmentLeaderboard(any(), any())).thenReturn(List.of(learnerApt));
        when(assignmentRepository.findLearnerAssignmentLeaderboard(any())).thenReturn(List.of(learnerAssign, strongerLearner));

        LeaderboardResponse learners = service.getLeaderboard(LeaderboardPeriod.MONTH, LeaderboardType.LEARNER);
        assertEquals(2, learners.entries().size());
        assertEquals("Lê Bảo Trâm", learners.entries().get(0).fullName());
        assertEquals("5 mốc học", learners.entries().get(0).metricLabel());
        assertEquals(currentUser.getId(), learners.entries().get(1).userId());
        assertTrue(learners.entries().get(1).currentUser());
        assertNotNull(learners.currentUserEntry());

        VolunteerLeaderboardRow volRow = new VolunteerLeaderboardRow() {
            public UUID getUserId() { return otherId; }
            public String getFullName() { return "Phạm Quốc Huy"; }
            public String getAvatarUrl() { return null; }
            public String getRegion() { return "Hà Nội"; }
            public Double getReputationScore() { return 5.0; }
            public Long getActivityCount() { return 3L; }
            public Double getTotalHours() { return 9.0; }
        };
        when(participantRepository.findVolunteerLeaderboard(any(), any())).thenReturn(List.of(volRow));

        LeaderboardResponse volunteers = service.getLeaderboard(LeaderboardPeriod.ALL, LeaderboardType.VOLUNTEER);
        assertEquals(1, volunteers.entries().size());
        assertEquals("9 giờ CĐ", volunteers.entries().get(0).metricLabel());
        assertEquals("3 hoạt động", volunteers.entries().get(0).secondaryLabel());
    }

    private void authenticate(User user) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getEmail(), null, List.of()));
        when(userRepository.findByEmail(eq(user.getEmail()))).thenReturn(Optional.of(user));
    }
}
