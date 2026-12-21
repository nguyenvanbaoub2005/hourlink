package com.hourlink.notification.repository;

import com.hourlink.notification.entity.UserPushToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserPushTokenRepository extends JpaRepository<UserPushToken, UUID> {

    Optional<UserPushToken> findByToken(String token);

    List<UserPushToken> findAllByUser_Id(UUID userId);

    @Transactional
    void deleteByToken(String token);

    @Transactional
    void deleteByTokenAndUser_Email(String token, String email);

    @Query("SELECT DISTINCT t.user.id FROM UserPushToken t WHERE t.user.id IN :userIds")
    List<UUID> findDistinctUserIdsWithTokens(@Param("userIds") Collection<UUID> userIds);
}
