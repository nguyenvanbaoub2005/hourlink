package com.hourlink.appointment.repository;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.LocalDate;

@Repository
public interface AppointmentRepository extends JpaRepository<Appointment, UUID>, JpaSpecificationExecutor<Appointment> {

    long countByStatus(AppointmentStatus status);

    @Query("SELECT a FROM Appointment a WHERE a.provider.id = :userId OR a.receiver.id = :userId")
    Page<Appointment> findByUserId(@Param("userId") UUID userId, Pageable pageable);

    @Query("SELECT a FROM Appointment a WHERE (a.provider.id = :userId OR a.receiver.id = :userId) AND a.status IN :statuses")
    Page<Appointment> findByUserIdAndStatusIn(@Param("userId") UUID userId, @Param("statuses") List<AppointmentStatus> statuses, Pageable pageable);

    @Query("SELECT a FROM Appointment a WHERE (a.provider.id = :userId OR a.receiver.id = :userId) AND a.status = :status")
    Page<Appointment> findByUserIdAndStatus(@Param("userId") UUID userId, @Param("status") AppointmentStatus status, Pageable pageable);

    Optional<Appointment> findByInvitationId(UUID invitationId);

    @Query("SELECT COUNT(a) > 0 FROM Appointment a WHERE (a.provider.id = :userId OR a.receiver.id = :userId) AND a.status IN :statuses")
    boolean hasActiveAppointments(@Param("userId") UUID userId, @Param("statuses") List<AppointmentStatus> statuses);

    /** Kiểm tra kỹ năng có đang được dùng trong lịch hẹn chưa hoàn tất không (dùng khi Admin xóa kỹ năng) */
    boolean existsBySkill_IdAndStatusIn(UUID skillId, List<AppointmentStatus> statuses);

    /** Kiểm tra yêu cầu hỗ trợ có đang trong lịch hẹn chưa hoàn tất không */
    @Query("SELECT COUNT(a) > 0 FROM Appointment a WHERE a.invitation IS NOT NULL AND a.invitation.helpRequest.id = :helpRequestId AND a.status IN :statuses")
    boolean existsByHelpRequestIdAndStatusIn(@Param("helpRequestId") UUID helpRequestId, @Param("statuses") List<AppointmentStatus> statuses);

    Optional<Appointment> findFirstByInvitation_IdAndStatusInOrderByCreatedAtDesc(
            UUID invitationId, List<AppointmentStatus> statuses);

    Optional<Appointment> findFirstByPreviousAppointment_IdOrderByCreatedAtDesc(UUID previousAppointmentId);

    /** Các lịch giữ chỗ của 1 người dùng bị giao khung giờ [startTime, endTime) trong cùng ngày. */
    @Query("""
            SELECT a FROM Appointment a
            WHERE (a.provider.id = :userId OR a.receiver.id = :userId)
              AND a.appointmentDate = :date
              AND a.status IN :statuses
              AND a.startTime < :endTime
              AND a.endTime > :startTime
              AND (:excludeId IS NULL OR a.id <> :excludeId)
            ORDER BY a.startTime ASC
            """)
    List<Appointment> findOverlappingAppointments(
            @Param("userId") UUID userId,
            @Param("date") java.time.LocalDate date,
            @Param("startTime") java.time.LocalTime startTime,
            @Param("endTime") java.time.LocalTime endTime,
            @Param("statuses") List<AppointmentStatus> statuses,
            @Param("excludeId") UUID excludeId);

    /** Tất cả lịch giữ chỗ của 1 người dùng trong một ngày, sắp theo giờ bắt đầu tăng dần. */
    @Query("""
            SELECT a FROM Appointment a
            WHERE (a.provider.id = :userId OR a.receiver.id = :userId)
              AND a.appointmentDate = :date
              AND a.status IN :statuses
            ORDER BY a.startTime ASC
            """)
    List<Appointment> findBookedOnDate(
            @Param("userId") UUID userId,
            @Param("date") java.time.LocalDate date,
            @Param("statuses") List<AppointmentStatus> statuses);

    /** Lấy batch lịch giữ chỗ của nhiều người dùng trong khoảng ngày [startDate, endDate]. */
    @Query("""
            SELECT a FROM Appointment a
            JOIN FETCH a.provider p
            JOIN FETCH a.receiver r
            WHERE (p.id IN :userIds OR r.id IN :userIds)
              AND a.appointmentDate >= :startDate
              AND a.appointmentDate <= :endDate
              AND a.status IN :statuses
            ORDER BY a.appointmentDate ASC, a.startTime ASC
            """)
    List<Appointment> findBookedInDateRangeForUsers(
            @Param("userIds") Collection<UUID> userIds,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("statuses") List<AppointmentStatus> statuses);

    /** Lịch đang hoạt động mới nhất của một cặp người, không phụ thuộc lời mời nào. */
    @Query("""
            SELECT a FROM Appointment a
            WHERE ((a.provider.id = :firstUserId AND a.receiver.id = :secondUserId)
                OR (a.provider.id = :secondUserId AND a.receiver.id = :firstUserId))
              AND a.status IN :statuses
            ORDER BY a.createdAt DESC
            """)
    List<Appointment> findActiveBetweenUsers(
            @Param("firstUserId") UUID firstUserId,
            @Param("secondUserId") UUID secondUserId,
            @Param("statuses") List<AppointmentStatus> statuses,
            Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Appointment a WHERE a.id = :id")
    Optional<Appointment> findByIdForUpdate(@Param("id") UUID id);

    /** Các lịch cần đồng bộ trạng thái theo thời gian, khóa để tránh scheduler xử lý trùng. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT a FROM Appointment a
            WHERE a.status IN :statuses AND a.appointmentDate <= :latestDate
            """)
    List<Appointment> findLifecycleCandidatesForUpdate(
            @Param("statuses") List<AppointmentStatus> statuses,
            @Param("latestDate") LocalDate latestDate);

    /** Các lịch hẹn sắp tới/đang hoạt động của người dùng kèm đầy đủ thông tin để đưa vào ngữ cảnh AI. */
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"provider", "receiver", "skill"})
    @Query("""
            SELECT a FROM Appointment a
            WHERE (a.provider.id = :userId OR a.receiver.id = :userId)
              AND a.status IN :statuses
            ORDER BY a.appointmentDate ASC, a.startTime ASC
            """)
    List<Appointment> findUpcomingWithDetailsForUser(
            @Param("userId") UUID userId,
            @Param("statuses") List<AppointmentStatus> statuses,
            Pageable pageable);

    interface AppointmentLeaderboardRow {
        UUID getUserId();
        String getFullName();
        String getAvatarUrl();
        String getRegion();
        Double getReputationScore();
        Long getSessionCount();
        Double getTotalHours();
    }

    @Query("""
            SELECT a.appointmentDate FROM Appointment a
            WHERE (a.provider.id = :userId OR a.receiver.id = :userId)
              AND a.status = com.hourlink.appointment.enums.AppointmentStatus.COMPLETED
            """)
    List<LocalDate> findCompletedDatesByUserId(@Param("userId") UUID userId);

    @Query("""
            SELECT u.id AS userId,
                   u.fullName AS fullName,
                   u.avatarUrl AS avatarUrl,
                   u.region AS region,
                   u.reputationScore AS reputationScore,
                   COUNT(a.id) AS sessionCount,
                   COALESCE(SUM(a.timeCreditAmount), 0.0) AS totalHours
            FROM Appointment a
            JOIN a.provider u
            WHERE a.status = com.hourlink.appointment.enums.AppointmentStatus.COMPLETED
              AND u.isDeleted = false
              AND u.isLocked = false
              AND u.userType <> com.hourlink.user.enums.UserType.admin
              AND (:sinceDate IS NULL OR a.appointmentDate >= :sinceDate)
            GROUP BY u.id, u.fullName, u.avatarUrl, u.region, u.reputationScore
            ORDER BY COUNT(a.id) DESC, COALESCE(SUM(a.timeCreditAmount), 0.0) DESC, u.reputationScore DESC
            """)
    List<AppointmentLeaderboardRow> findMentorLeaderboard(
            @Param("sinceDate") LocalDate sinceDate,
            Pageable pageable);

    @Query("""
            SELECT u.id AS userId,
                   u.fullName AS fullName,
                   u.avatarUrl AS avatarUrl,
                   u.region AS region,
                   u.reputationScore AS reputationScore,
                   COUNT(a.id) AS sessionCount,
                   COALESCE(SUM(a.timeCreditAmount), 0.0) AS totalHours
            FROM Appointment a
            JOIN a.receiver u
            WHERE a.status = com.hourlink.appointment.enums.AppointmentStatus.COMPLETED
              AND u.isDeleted = false
              AND u.isLocked = false
              AND u.userType <> com.hourlink.user.enums.UserType.admin
              AND (:sinceDate IS NULL OR a.appointmentDate >= :sinceDate)
            GROUP BY u.id, u.fullName, u.avatarUrl, u.region, u.reputationScore
            ORDER BY COUNT(a.id) DESC, COALESCE(SUM(a.timeCreditAmount), 0.0) DESC, u.reputationScore DESC
            """)
    List<AppointmentLeaderboardRow> findLearnerAppointmentLeaderboard(
            @Param("sinceDate") LocalDate sinceDate,
            Pageable pageable);
}
