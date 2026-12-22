-- ============================================================================
-- HourLink - Seed du lieu lich ranh theo tuan mau (user_availability_slot)
-- MySQL 8.0+ | Idempotent: chay lai nhieu lan khong nhan doi dong nao.
--
-- Chi chen 3 khung gio ranh/tuan cho moi tai khoan active non-admin CHUA co
-- bat ky slot active nao trong bang `user_availability_slot`.
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+07:00';

START TRANSACTION;

INSERT INTO user_availability_slot (
    id, created_at, updated_at, user_id, day_of_week, start_time, end_time, is_active
)
SELECT
    UUID_TO_BIN(UUID()),
    UTC_TIMESTAMP(6),
    UTC_TIMESTAMP(6),
    u.id,
    CASE
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 1 THEN 1
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 2 THEN 3
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 3 THEN 6
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 1 THEN 2
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 2 THEN 4
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 3 THEN 7
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 1 THEN 2
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 2 THEN 5
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 3 THEN 6
        WHEN idx.slot_idx = 1 THEN 1
        WHEN idx.slot_idx = 2 THEN 4
        ELSE 7
    END AS day_of_week,
    CASE
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 1 THEN TIME('19:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 2 THEN TIME('19:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 3 THEN TIME('09:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 1 THEN TIME('19:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 2 THEN TIME('19:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 3 THEN TIME('14:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 1 THEN TIME('08:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 2 THEN TIME('18:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 3 THEN TIME('14:00:00')
        WHEN idx.slot_idx = 1 THEN TIME('14:00:00')
        WHEN idx.slot_idx = 2 THEN TIME('18:30:00')
        ELSE TIME('09:00:00')
    END AS start_time,
    CASE
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 1 THEN TIME('21:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 2 THEN TIME('21:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 0 AND idx.slot_idx = 3 THEN TIME('11:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 1 THEN TIME('21:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 2 THEN TIME('21:00:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 1 AND idx.slot_idx = 3 THEN TIME('16:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 1 THEN TIME('10:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 2 THEN TIME('20:30:00')
        WHEN MOD(CRC32(HEX(u.id)), 4) = 2 AND idx.slot_idx = 3 THEN TIME('16:30:00')
        WHEN idx.slot_idx = 1 THEN TIME('16:00:00')
        WHEN idx.slot_idx = 2 THEN TIME('21:00:00')
        ELSE TIME('11:30:00')
    END AS end_time,
    b'1'
FROM users u
CROSS JOIN (
    SELECT 1 AS slot_idx
    UNION ALL SELECT 2
    UNION ALL SELECT 3
) idx
WHERE u.is_deleted = b'0'
  AND u.is_locked = b'0'
  AND u.user_type <> 'admin'
  AND NOT EXISTS (
      SELECT 1
      FROM user_availability_slot s
      WHERE s.user_id = u.id
        AND s.is_active = b'1'
  );

COMMIT;
