package com.hourlink.user.repository;

import com.hourlink.user.entity.User;
import com.hourlink.user.enums.UserType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {
    Optional<User> findByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.email = :email")
    Optional<User> findByEmailForUpdate(@Param("email") String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") UUID id);

    boolean existsByEmail(String email);
    boolean existsByPhone(String phone);

    @Query("""
            SELECT u FROM User u
            WHERE u.isDeleted = false
              AND u.isLocked = false
              AND (:userType IS NULL OR u.userType = :userType)
              AND NOT EXISTS (
                  SELECT 1 FROM UserRole ur
                  JOIN ur.role r
                  WHERE ur.user = u AND r.roleCode = 'ROLE_ADMIN'
              )
            """)
    List<User> findActiveNonAdminUsersByType(@Param("userType") UserType userType);

    @Query("""
            SELECT COUNT(u) FROM User u
            WHERE u.isDeleted = false
              AND u.isLocked = false
              AND (:userType IS NULL OR u.userType = :userType)
              AND NOT EXISTS (
                  SELECT 1 FROM UserRole ur
                  JOIN ur.role r
                  WHERE ur.user = u AND r.roleCode = 'ROLE_ADMIN'
              )
            """)
    long countActiveNonAdminUsersByType(@Param("userType") UserType userType);
}
