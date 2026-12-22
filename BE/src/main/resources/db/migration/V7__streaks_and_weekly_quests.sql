-- V7: Weekly quest reward claim tracking for Gamification (Streaks, Quests & Leaderboard).

CREATE TABLE IF NOT EXISTS user_quest_claim (
    id BINARY(16) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NULL,
    user_id BINARY(16) NOT NULL,
    quest_code VARCHAR(50) NOT NULL,
    period_key VARCHAR(20) NOT NULL,
    reward_tc DOUBLE NOT NULL,
    claimed_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_user_quest_claim PRIMARY KEY (id),
    CONSTRAINT uq_user_quest_claim_period UNIQUE (user_id, quest_code, period_key),
    CONSTRAINT fk_user_quest_claim_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_user_quest_claim_user_period ON user_quest_claim (user_id, period_key);
