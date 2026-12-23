package com.hourlink.auth.repository;

import com.hourlink.auth.entity.UserVerification;
import com.hourlink.auth.enums.VerificationPurpose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserVerificationRepository extends JpaRepository<UserVerification, UUID> {

    Optional<UserVerification> findTopByUser_IdAndPurposeOrderByCreatedAtDesc(
            UUID userId, VerificationPurpose purpose);

    List<UserVerification> findByUser_IdAndPurposeAndConsumedAtIsNull(
            UUID userId, VerificationPurpose purpose);
}
