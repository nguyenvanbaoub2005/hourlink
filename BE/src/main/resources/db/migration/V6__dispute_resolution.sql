-- V6: Dispute resolution schema for DISPUTED appointments and atomic Time Credit escrow settlement.

ALTER TABLE dispute
    ADD COLUMN appointment_id BINARY(16) NOT NULL,
    ADD COLUMN opened_by BINARY(16) NOT NULL,
    ADD COLUMN reason TEXT NOT NULL,
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    ADD COLUMN resolution_type VARCHAR(30) NULL,
    ADD COLUMN refund_amount DOUBLE NULL,
    ADD COLUMN provider_payout_amount DOUBLE NULL,
    ADD COLUMN resolved_by BINARY(16) NULL,
    ADD COLUMN resolution_note TEXT NULL,
    ADD COLUMN resolved_at DATETIME(6) NULL,
    ADD CONSTRAINT uq_dispute_appointment UNIQUE (appointment_id),
    ADD CONSTRAINT fk_dispute_appointment FOREIGN KEY (appointment_id) REFERENCES appointment (id),
    ADD CONSTRAINT fk_dispute_opened_by FOREIGN KEY (opened_by) REFERENCES users (id),
    ADD CONSTRAINT fk_dispute_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id);

CREATE INDEX idx_dispute_status_created ON dispute (status, created_at);
