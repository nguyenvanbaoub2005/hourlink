package com.hourlink.admin.repository;

import com.hourlink.admin.entity.AdminActionLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
public interface AdminActionLogRepository
        extends JpaRepository<AdminActionLog, UUID>, JpaSpecificationExecutor<AdminActionLog> {

    long countByCreatedAtGreaterThanEqual(Instant since);

    @Query("SELECT DISTINCT a.actionType FROM AdminActionLog a WHERE a.actionType <> '' ORDER BY a.actionType ASC")
    List<String> findDistinctActionTypes();

    @Query("SELECT DISTINCT a.adminEmail, a.adminName FROM AdminActionLog a WHERE a.adminEmail <> '' ORDER BY a.adminName ASC")
    List<Object[]> findDistinctAdmins();
}
