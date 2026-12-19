package com.hourlink.assignment.repository;

import com.hourlink.assignment.entity.AssignmentCriterion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AssignmentCriterionRepository extends JpaRepository<AssignmentCriterion, UUID> {

    List<AssignmentCriterion> findAllByAssignment_IdOrderByOrderIndexAsc(UUID assignmentId);

    void deleteAllByAssignment_Id(UUID assignmentId);
}
