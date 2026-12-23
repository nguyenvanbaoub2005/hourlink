package com.hourlink.assignment.repository;

import com.hourlink.assignment.entity.SubmissionCriterionScore;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface SubmissionCriterionScoreRepository extends JpaRepository<SubmissionCriterionScore, UUID> {

    List<SubmissionCriterionScore> findAllBySubmission_IdOrderByCreatedAtAsc(UUID submissionId);

    List<SubmissionCriterionScore> findAllBySubmission_IdInOrderByCreatedAtAsc(Collection<UUID> submissionIds);

    void deleteAllBySubmission_Id(UUID submissionId);
}
