package com.hourlink.assignment.repository;

import com.hourlink.assignment.entity.Assignment;
import com.hourlink.assignment.enums.AssignmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AssignmentRepository extends JpaRepository<Assignment, UUID> {

    List<Assignment> findAllByAppointment_IdAndDeletedFalseOrderByOrderIndexAscCreatedAtAsc(UUID appointmentId);

    long countByAppointment_IdAndDeletedFalse(UUID appointmentId);

    Optional<Assignment> findByIdAndDeletedFalse(UUID id);

    List<Assignment> findAllByLearner_IdAndDeletedFalseOrderByCreatedAtDesc(UUID learnerId);

    List<Assignment> findAllByMentor_IdAndDeletedFalseOrderByCreatedAtDesc(UUID mentorId);

    long countByLearner_IdAndStatusInAndDeletedFalse(UUID learnerId, Collection<AssignmentStatus> statuses);

    long countByMentor_IdAndStatusInAndDeletedFalse(UUID mentorId, Collection<AssignmentStatus> statuses);
}
