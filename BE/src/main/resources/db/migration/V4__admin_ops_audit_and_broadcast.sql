-- V4: Admin Ops Suite — expand admin_action_log for unified audit trail and add admin_broadcast table

ALTER TABLE `admin_action_log`
  ADD COLUMN `admin_id` binary(16) DEFAULT NULL,
  ADD COLUMN `admin_email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN `admin_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN `action_type` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN `target_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SYSTEM',
  ADD COLUMN `target_id` binary(16) DEFAULT NULL,
  ADD COLUMN `target_label` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  ADD COLUMN `summary` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN `details` text COLLATE utf8mb4_unicode_ci,
  ADD KEY `idx_audit_created_at` (`created_at`),
  ADD KEY `idx_audit_admin_created` (`admin_id`, `created_at`),
  ADD KEY `idx_audit_action_created` (`action_type`, `created_at`),
  ADD KEY `idx_audit_target_created` (`target_type`, `created_at`),
  ADD CONSTRAINT `fk_audit_admin` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`);

-- Backfill historical user_admin_actions rows into unified admin_action_log (no-op on empty DB)
INSERT INTO `admin_action_log` (
  `id`, `created_at`, `updated_at`, `admin_id`, `admin_email`, `admin_name`,
  `action_type`, `target_type`, `target_id`, `target_label`, `summary`, `details`
)
SELECT
  uaa.`id`,
  uaa.`created_at`,
  uaa.`updated_at`,
  uaa.`admin_id`,
  COALESCE(adm.`email`, ''),
  LEFT(COALESCE(adm.`full_name`, 'Quản trị viên'), 150),
  LEFT(uaa.`action_type`, 64),
  CASE
    WHEN uaa.`action_type` LIKE 'WALLET_%' THEN 'WALLET'
    WHEN uaa.`action_type` LIKE 'SKILL_%' THEN 'SKILL'
    WHEN uaa.`action_type` LIKE 'HELP_REQUEST_%' THEN 'HELP_REQUEST'
    ELSE 'USER'
  END,
  uaa.`user_id`,
  LEFT(CONCAT(COALESCE(tgt.`full_name`, 'Người dùng'), ' (', COALESCE(tgt.`email`, ''), ')'), 255),
  LEFT(CONCAT(uaa.`action_type`, ' — ', COALESCE(tgt.`full_name`, 'Người dùng')), 500),
  uaa.`reason`
FROM `user_admin_actions` uaa
LEFT JOIN `users` adm ON adm.`id` = uaa.`admin_id`
LEFT JOIN `users` tgt ON tgt.`id` = uaa.`user_id`;

CREATE TABLE IF NOT EXISTS `admin_broadcast` (
  `id` binary(16) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) DEFAULT NULL,
  `admin_id` binary(16) DEFAULT NULL,
  `admin_email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `admin_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `audience` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `send_push` bit(1) NOT NULL,
  `recipient_count` int NOT NULL,
  `push_queued_count` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_broadcast_created_at` (`created_at`),
  KEY `idx_broadcast_audience` (`audience`),
  KEY `fk_broadcast_admin` (`admin_id`),
  CONSTRAINT `fk_broadcast_admin` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
