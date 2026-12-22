package com.hourlink.gamification.entity;

import com.hourlink.common.entity.BaseEntity;
import com.hourlink.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;

/**
 * UserQuestClaim — Ghi nhận người dùng đã nhận thưởng nhiệm vụ tuần để chống cộng trùng.
 */
@Entity
@Table(
        name = "user_quest_claim",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_user_quest_claim_period",
                columnNames = {"user_id", "quest_code", "period_key"}
        ),
        indexes = @Index(name = "idx_user_quest_claim_user_period", columnList = "user_id,period_key")
)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserQuestClaim extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    User user;

    @Column(name = "quest_code", nullable = false, length = 50)
    String questCode;

    @Column(name = "period_key", nullable = false, length = 20)
    String periodKey;

    @Column(name = "reward_tc", nullable = false)
    Double rewardTc;

    @Column(name = "claimed_at", nullable = false)
    Instant claimedAt;
}
