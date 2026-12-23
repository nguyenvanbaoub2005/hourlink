package com.hourlink.assignment.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CriterionScoreResponse {
    UUID id;
    UUID criterionId;
    String criterionName;
    BigDecimal criterionMaxScore;
    BigDecimal score;
    String comment;
}
