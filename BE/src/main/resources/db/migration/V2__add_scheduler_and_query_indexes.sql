-- V2: Composite indexes for scheduled jobs (assignment reminders, appointment lifecycle),
-- admin overdue grading monitoring, and user notification feed.

CREATE INDEX idx_assignment_scheduler_due
    ON assignment (is_deleted, status, due_at);

CREATE INDEX idx_assignment_admin_pending_grade
    ON assignment (is_deleted, status, latest_submitted_at);

CREATE INDEX idx_appointment_lifecycle_status_date
    ON appointment (status, appointment_date);

CREATE INDEX idx_notification_user_read_created
    ON notification (user_id, is_read, created_at);
