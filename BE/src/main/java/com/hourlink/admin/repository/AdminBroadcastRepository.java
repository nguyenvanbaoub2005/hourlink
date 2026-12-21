package com.hourlink.admin.repository;

import com.hourlink.admin.entity.AdminBroadcast;
import com.hourlink.admin.enums.BroadcastAudience;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.UUID;

@Repository
public interface AdminBroadcastRepository extends JpaRepository<AdminBroadcast, UUID> {

    Page<AdminBroadcast> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<AdminBroadcast> findAllByAudienceOrderByCreatedAtDesc(BroadcastAudience audience, Pageable pageable);

    long countByCreatedAtGreaterThanEqual(Instant since);

    @Query("SELECT COALESCE(SUM(b.recipientCount), 0) FROM AdminBroadcast b")
    long sumRecipientCount();
}
