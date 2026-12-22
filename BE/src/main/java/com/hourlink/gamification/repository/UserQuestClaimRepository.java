package com.hourlink.gamification.repository;

import com.hourlink.gamification.entity.UserQuestClaim;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserQuestClaimRepository extends JpaRepository<UserQuestClaim, UUID> {

    List<UserQuestClaim> findByUser_IdAndPeriodKey(UUID userId, String periodKey);

    Optional<UserQuestClaim> findByUser_IdAndQuestCodeAndPeriodKey(
            UUID userId, String questCode, String periodKey);
}
