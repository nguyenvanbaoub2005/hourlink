-- V5: Hoàn thiện bảng user_verification cho luồng Quên mật khẩu qua OTP Email
-- và bổ sung users.password_changed_at để thu hồi JWT cũ khi đổi/đặt lại mật khẩu.

DELETE FROM user_verification;

ALTER TABLE user_verification
    ADD COLUMN user_id BINARY(16) NOT NULL,
    ADD COLUMN channel VARCHAR(20) NOT NULL,
    ADD COLUMN purpose VARCHAR(30) NOT NULL,
    ADD COLUMN otp_code_hash VARCHAR(255) NOT NULL,
    ADD COLUMN reset_token_hash VARCHAR(255) NULL,
    ADD COLUMN attempt_count INT NOT NULL DEFAULT 0,
    ADD COLUMN expires_at DATETIME(6) NOT NULL,
    ADD COLUMN reset_token_expires_at DATETIME(6) NULL,
    ADD COLUMN verified_at DATETIME(6) NULL,
    ADD COLUMN consumed_at DATETIME(6) NULL,
    ADD CONSTRAINT fk_user_verification_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    ADD INDEX idx_user_verification_user_purpose (user_id, purpose, created_at);

ALTER TABLE users
    ADD COLUMN password_changed_at DATETIME(6) NULL;
