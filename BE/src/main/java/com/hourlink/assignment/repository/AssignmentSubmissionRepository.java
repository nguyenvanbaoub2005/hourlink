package com.hourlink.assignment.repository;

import com.hourlink.assignment.entity.AssignmentSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AssignmentSubmissionRepository extends JpaRepository<AssignmentSubmission, UUID> {

    List<AssignmentSubmission> findAllByAssignment_IdOrderByAttemptNoDesc(UUID assignmentId);

    List<AssignmentSubmission> findAllByAssignment_IdIn(Collection<UUID> assignmentIds);

    Optional<AssignmentSubmission> findByIdAndAssignment_Id(UUID id, UUID assignmentId);

    Optional<AssignmentSubmission> findTopByAssignment_IdOrderByAttemptNoDesc(UUID assignmentId);
}
