package com.hourlink.user.repository;

import com.hourlink.user.entity.UserAvailabilitySlot;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface UserAvailabilitySlotRepository extends JpaRepository<UserAvailabilitySlot, UUID> {

    List<UserAvailabilitySlot> findByUser_IdAndIsActiveTrueOrderByDayOfWeekAscStartTimeAsc(UUID userId);

    List<UserAvailabilitySlot> findByUser_IdAndDayOfWeekAndIsActiveTrueOrderByStartTimeAsc(
            UUID userId, Integer dayOfWeek);

    List<UserAvailabilitySlot> findByUser_IdInAndIsActiveTrueOrderByUser_IdAscDayOfWeekAscStartTimeAsc(
            Collection<UUID> userIds);

    boolean existsByUser_IdAndIsActiveTrue(UUID userId);

    void deleteByUser_Id(UUID userId);
}
