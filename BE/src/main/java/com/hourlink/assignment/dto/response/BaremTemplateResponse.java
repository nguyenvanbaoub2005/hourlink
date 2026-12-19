package com.hourlink.assignment.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE)
public class BaremTemplateResponse {
    String categoryKey;
    String categoryName;
    String suggestedTitle;
    String suggestedDescription;
    BigDecimal totalMaxScore;
    List<TemplateCriterion> criteria;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @FieldDefaults(level = AccessLevel.PRIVATE)
    public static class TemplateCriterion {
        String name;
        String description;
        BigDecimal maxScore;
    }
}
