package com.hourlink.assignment.repository;

import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AssignmentRepository extends JpaRepository<Assignment, UUID>, JpaSpecificationExecutor<Assignment> {

    List<Assignment> findAllByAppointment_IdAndDeletedFalseOrderByOrderIndexAscCreatedAtAsc(UUID appointmentId);

    long countByAppointment_IdAndDeletedFalse(UUID appointmentId);

    Optional<Assignment> findByIdAndDeletedFalse(UUID id);

    List<Assignment> findAllByLearner_IdAndDeletedFalseOrderByCreatedAtDesc(UUID learnerId);

    List<Assignment> findAllByMentor_IdAndDeletedFalseOrderByCreatedAtDesc(UUID mentorId);

    @Query("""
            SELECT a FROM Assignment a
            JOIN FETCH a.appointment ap
            LEFT JOIN FETCH ap.skill s
            LEFT JOIN FETCH s.category
            JOIN FETCH a.mentor
            JOIN FETCH a.learner
            WHERE a.learner.id = :learnerId
              AND a.deleted = false
            ORDER BY a.createdAt DESC
            """)
    List<Assignment> findAllWithDetailsByLearnerId(@Param("learnerId") UUID learnerId);

    @Query("""
            SELECT a FROM Assignment a
            JOIN FETCH a.appointment ap
            LEFT JOIN FETCH ap.skill s
            LEFT JOIN FETCH s.category
            JOIN FETCH a.mentor
            JOIN FETCH a.learner
            WHERE a.mentor.id = :mentorId
              AND a.deleted = false
            ORDER BY a.createdAt DESC
            """)
    List<Assignment> findAllWithDetailsByMentorId(@Param("mentorId") UUID mentorId);

    @Query("""
            SELECT a FROM Assignment a
            JOIN FETCH a.appointment ap
            LEFT JOIN FETCH ap.skill s
            LEFT JOIN FETCH s.category
            JOIN FETCH a.mentor
            JOIN FETCH a.learner
            WHERE a.deleted = false
            ORDER BY a.createdAt DESC
            """)
    List<Assignment> findAllActiveWithDetails();

    long countByLearner_IdAndStatusInAndDeletedFalse(UUID learnerId, Collection<AssignmentStatus> statuses);

    long countByMentor_IdAndStatusInAndDeletedFalse(UUID mentorId, Collection<AssignmentStatus> statuses);

    @Query("""
            SELECT a FROM Assignment a
            JOIN FETCH a.learner
            JOIN FETCH a.mentor
            WHERE a.deleted = false
              AND a.dueAt IS NOT NULL
              AND a.status IN :statuses
              AND a.dueAt <= :horizon
              AND (a.reminder24hSentAt IS NULL OR a.reminder2hSentAt IS NULL OR a.overdueNotifiedAt IS NULL)
            """)
    List<Assignment> findReminderCandidates(
            @Param("statuses") Collection<AssignmentStatus> statuses,
            @Param("horizon") Instant horizon
    );

    interface LearnerAssignmentLeaderboardRow {
        UUID getUserId();
        String getFullName();
        String getAvatarUrl();
        String getRegion();
        Double getReputationScore();
        Long getPassedCount();
        Double getAvgScore();
    }

    @Query("""
            SELECT COALESCE(a.latestGradedAt, a.latestSubmittedAt, a.updatedAt) FROM Assignment a
            WHERE a.learner.id = :learnerId
              AND a.deleted = false
              AND (a.status = com.hourlink.assignment.enums.AssignmentStatus.PASSED OR a.latestGradedAt IS NOT NULL)
            """)
    List<Instant> findPassedOrGradedTimestampsByLearnerId(@Param("learnerId") UUID learnerId);

    @Query("""
            SELECT u.id AS userId,
                   u.fullName AS fullName,
                   u.avatarUrl AS avatarUrl,
                   u.region AS region,
                   u.reputationScore AS reputationScore,
                   COUNT(a.id) AS passedCount,
                   COALESCE(AVG(a.latestScore), 0.0) AS avgScore
            FROM Assignment a
            JOIN a.learner u
            WHERE a.deleted = false
              AND a.status = com.hourlink.assignment.enums.AssignmentStatus.PASSED
              AND u.isDeleted = false
              AND u.isLocked = false
              AND u.userType <> com.hourlink.user.enums.UserType.admin
              AND (:since IS NULL OR COALESCE(a.latestGradedAt, a.updatedAt) >= :since)
            GROUP BY u.id, u.fullName, u.avatarUrl, u.region, u.reputationScore
            """)
    List<LearnerAssignmentLeaderboardRow> findLearnerAssignmentLeaderboard(@Param("since") Instant since);
}
