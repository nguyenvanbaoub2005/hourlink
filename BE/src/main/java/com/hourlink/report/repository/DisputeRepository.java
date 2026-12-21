package com.hourlink.report.repository;

import com.hourlink.report.entity.Dispute;
import com.hourlink.report.enums.DisputeStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DisputeRepository extends JpaRepository<Dispute, UUID> {

    @EntityGraph(attributePaths = {"openedBy", "resolvedBy"})
    Optional<Dispute> findByAppointmentId(UUID appointmentId);

    @EntityGraph(attributePaths = {"openedBy", "resolvedBy"})
    List<Dispute> findByAppointmentIdIn(Collection<UUID> appointmentIds);

    long countByStatus(DisputeStatus status);
}
