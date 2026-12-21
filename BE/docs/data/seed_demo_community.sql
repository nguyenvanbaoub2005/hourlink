-- ============================================================================
-- HourLink - Seed du lieu demo chuan nghiep vu cho module Cong dong (US-35 -> US-38)
-- MySQL 8.0+
--
-- Noi dung thuc hien (idempotent - chay lai khong nhan doi, khong lech vi):
--   1. Don ban ghi user_role mo coi (role_id khong ton tai) va dong bo role cho
--      toan bo tai khoan active hien co theo user_type (khong dung ROLE_ADMIN).
--   2. Tao 4 tai khoan To chuc demo da xac thuc (ROLE_ORGANIZATION, vi 5 TC khop so cai).
--   3. Tao 3 tai khoan Tinh nguyen vien demo da xac thuc (ROLE_USER, vi 5 TC khop so cai).
--   4. Tao 8 hoat dong cong dong du 4 trang thai (5 OPEN, 1 CLOSED, 1 COMPLETED, 1 CANCELLED).
--   5. Tao 12 ban ghi activity_participant va cong bu Time Credit (BONUS) khop so cai
--      cho cac luot CONFIRMED theo dung WalletService.addCommunityCredit.
--   6. Tao 6 ban ghi community_organization_follow hop le (to chuc da co hoat dong).
--
-- Mat khau chung cua cac tai khoan demo: Demo@123
-- Vi du dang nhap to chuc: org.xanh@hourlink.vn / org.techclub@hourlink.vn
-- Vi du dang nhap tinh nguyen vien: demo.tinhnguyen1@hourlink.vn
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+07:00';

-- Kiem tra tien dieu kien bang role truoc khi sua du lieu.
DROP PROCEDURE IF EXISTS hourlink_assert_community_demo_seed;
DELIMITER $$
CREATE PROCEDURE hourlink_assert_community_demo_seed()
BEGIN
    IF (SELECT COUNT(*) FROM role WHERE role_code = 'ROLE_ORGANIZATION') <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Community demo seed can dung mot role ROLE_ORGANIZATION';
    END IF;

    IF (SELECT COUNT(*) FROM role WHERE role_code = 'ROLE_USER') <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Community demo seed can dung mot role ROLE_USER';
    END IF;
END$$
DELIMITER ;

CALL hourlink_assert_community_demo_seed();
DROP PROCEDURE hourlink_assert_community_demo_seed;

START TRANSACTION;

-- --------------------------------------------------------------------------
-- 1. Sua va dong bo toan ven bang user_role cho cac tai khoan hien co
-- --------------------------------------------------------------------------
DELETE ur
FROM user_role ur
LEFT JOIN role r ON r.role_id = ur.role_id
WHERE r.role_id IS NULL;

-- Bo ROLE_USER cu bi gan nham tren tai khoan organization (khong dung ROLE_ADMIN).
DELETE ur
FROM user_role ur
JOIN role r ON r.role_id = ur.role_id AND r.role_code = 'ROLE_USER'
JOIN users u ON u.id = ur.user_id
WHERE u.is_deleted = 0
  AND u.user_type = 'organization'
  AND NOT EXISTS (
      SELECT 1
      FROM (
          SELECT ur2.user_id
          FROM user_role ur2
          JOIN role r2 ON r2.role_id = ur2.role_id
          WHERE r2.role_code = 'ROLE_ADMIN'
      ) admins
      WHERE admins.user_id = u.id
  );

-- Gan ROLE_ORGANIZATION cho moi tai khoan organization active chua co role (tru admin).
INSERT INTO user_role (id, user_id, role_id, assigned_at)
SELECT UUID_TO_BIN(UUID()), u.id, r_org.role_id, NOW()
FROM users u
CROSS JOIN (SELECT role_id FROM role WHERE role_code = 'ROLE_ORGANIZATION' LIMIT 1) r_org
WHERE u.is_deleted = 0
  AND u.user_type = 'organization'
  AND NOT EXISTS (
      SELECT 1
      FROM user_role ur2
      JOIN role r2 ON r2.role_id = ur2.role_id
      WHERE ur2.user_id = u.id AND r2.role_code IN ('ROLE_ORGANIZATION', 'ROLE_ADMIN')
  );

-- Gan ROLE_USER cho moi tai khoan individual active chua co role (tru admin).
INSERT INTO user_role (id, user_id, role_id, assigned_at)
SELECT UUID_TO_BIN(UUID()), u.id, r_usr.role_id, NOW()
FROM users u
CROSS JOIN (SELECT role_id FROM role WHERE role_code = 'ROLE_USER' LIMIT 1) r_usr
WHERE u.is_deleted = 0
  AND u.user_type = 'individual'
  AND NOT EXISTS (
      SELECT 1
      FROM user_role ur2
      JOIN role r2 ON r2.role_id = ur2.role_id
      WHERE ur2.user_id = u.id AND r2.role_code IN ('ROLE_USER', 'ROLE_ADMIN')
  );

-- --------------------------------------------------------------------------
-- 2. 4 tai khoan To chuc demo (da xac thuc) + 3 Tinh nguyen vien demo
-- --------------------------------------------------------------------------
-- BCrypt cua mat khau Demo@123 (dong bo voi seed_demo_balanced.sql).
SET @demo_password_hash = '$2y$10$SrH7yizfMPTvMh1FNp9EV.K/Xlql6KtMoEyCEeczV5mGT3U46ye16';

SET @demo_orgs = JSON_ARRAY(
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000001', 'email', 'org.xanh@hourlink.vn',
        'phone', '0899000201', 'fullName', 'CLB Vì Môi Trường Xanh', 'dob', '2020-01-15',
        'region', 'TP. HCM', 'occupation', 'Tổ chức tình nguyện môi trường',
        'languages', 'Tiếng Việt, Tiếng Anh',
        'bio', 'Cộng đồng thanh niên tổ chức các chiến dịch dọn rác, trồng cây và phân loại rác thải nhựa định kỳ.',
        'reputation', 4.9, 'sessions', 18, 'cancelRate', 0.5),
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000002', 'email', 'org.techclub@hourlink.vn',
        'phone', '0899000202', 'fullName', 'CLB Lập Trình Sinh Viên IT', 'dob', '2019-09-05',
        'region', 'Hà Nội', 'occupation', 'Câu lạc bộ học thuật công nghệ',
        'languages', 'Tiếng Việt, Tiếng Anh',
        'bio', 'CLB kết nối sinh viên CNTT qua workshop thực hành, mentoring đồ án và chia sẻ kỹ năng lập trình miễn phí.',
        'reputation', 4.8, 'sessions', 24, 'cancelRate', 0.8),
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000003', 'email', 'org.trithuc@hourlink.vn',
        'phone', '0899000203', 'fullName', 'Quỹ Chia Sẻ Tri Thức Cộng Đồng', 'dob', '2018-06-20',
        'region', 'Đà Nẵng', 'occupation', 'Quỹ giáo dục & hướng nghiệp',
        'languages', 'Tiếng Việt, Tiếng Anh',
        'bio', 'Hỗ trợ thư viện vùng cao, tủ sách cộng đồng và chương trình hướng nghiệp miễn phí cho sinh viên.',
        'reputation', 4.9, 'sessions', 31, 'cancelRate', 0.4),
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000004', 'email', 'org.suckhoe@hourlink.vn',
        'phone', '0899000204', 'fullName', 'Hội Chạy Bộ & Sức Khỏe Trẻ', 'dob', '2021-03-10',
        'region', 'TP. HCM', 'occupation', 'Hội nhóm thể thao cộng đồng',
        'languages', 'Tiếng Việt',
        'bio', 'Tổ chức các buổi chạy bộ thiện nguyện, rèn luyện thể chất và lan tỏa lối sống lành mạnh mỗi tuần.',
        'reputation', 4.7, 'sessions', 12, 'cancelRate', 1.2)
);

INSERT INTO users (
    id, created_at, updated_at, full_name, email, phone, password_hash, dob,
    region, occupation, user_type, avatar_url, bio, languages, is_verified,
    is_locked, is_deleted, reputation_score, completed_sessions, cancel_rate,
    warning_count
)
SELECT
    UUID_TO_BIN(j.id), DATE_SUB(NOW(), INTERVAL 20 DAY), NOW(),
    j.full_name, j.email, j.phone, @demo_password_hash, j.dob,
    j.region, j.occupation, 'organization', NULL, j.bio, j.languages,
    1, 0, 0, j.reputation, j.sessions, j.cancel_rate, 0
FROM JSON_TABLE(@demo_orgs, '$[*]' COLUMNS (
    id VARCHAR(36) PATH '$.id',
    email VARCHAR(150) PATH '$.email',
    phone VARCHAR(20) PATH '$.phone',
    full_name VARCHAR(150) PATH '$.fullName',
    dob DATE PATH '$.dob',
    region VARCHAR(200) PATH '$.region',
    occupation VARCHAR(150) PATH '$.occupation',
    languages VARCHAR(255) PATH '$.languages',
    bio TEXT PATH '$.bio',
    reputation DOUBLE PATH '$.reputation',
    sessions INT PATH '$.sessions',
    cancel_rate DOUBLE PATH '$.cancelRate'
)) AS j
WHERE NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = UUID_TO_BIN(j.id)
       OR u.email = j.email COLLATE utf8mb4_unicode_ci
       OR u.phone = j.phone COLLATE utf8mb4_unicode_ci
);

SET @demo_volunteers = JSON_ARRAY(
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000101', 'email', 'demo.tinhnguyen1@hourlink.vn',
        'phone', '0899000211', 'fullName', 'Trần Minh Quân', 'dob', '2002-05-14',
        'region', 'TP. HCM', 'occupation', 'Sinh viên Kỹ thuật Phần mềm',
        'languages', 'Tiếng Việt, Tiếng Anh',
        'bio', 'Tích cực tham gia các hoạt động môi trường và mentoring công nghệ tại TP. HCM.',
        'reputation', 4.9, 'sessions', 9, 'cancelRate', 0.0),
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000102', 'email', 'demo.tinhnguyen2@hourlink.vn',
        'phone', '0899000212', 'fullName', 'Nguyễn Thảo Linh', 'dob', '2003-08-22',
        'region', 'Hà Nội', 'occupation', 'Sinh viên Kinh tế',
        'languages', 'Tiếng Việt, Tiếng Anh',
        'bio', 'Yêu thích công tác xã hội, phân loại sách và hỗ trợ các sự kiện sinh viên.',
        'reputation', 4.8, 'sessions', 7, 'cancelRate', 1.0),
    JSON_OBJECT('id', 'd0040000-0000-4000-8000-000000000103', 'email', 'demo.tinhnguyen3@hourlink.vn',
        'phone', '0899000213', 'fullName', 'Lê Hoàng Phúc', 'dob', '2001-11-09',
        'region', 'Đà Nẵng', 'occupation', 'Nhân viên thiết kế',
        'languages', 'Tiếng Việt',
        'bio', 'Thường xuyên đồng hành cùng các chiến dịch thiện nguyện và thể thao cuối tuần.',
        'reputation', 4.7, 'sessions', 6, 'cancelRate', 1.5)
);

INSERT INTO users (
    id, created_at, updated_at, full_name, email, phone, password_hash, dob,
    region, occupation, user_type, avatar_url, bio, languages, is_verified,
    is_locked, is_deleted, reputation_score, completed_sessions, cancel_rate,
    warning_count
)
SELECT
    UUID_TO_BIN(j.id), DATE_SUB(NOW(), INTERVAL 18 DAY), NOW(),
    j.full_name, j.email, j.phone, @demo_password_hash, j.dob,
    j.region, j.occupation, 'individual', NULL, j.bio, j.languages,
    1, 0, 0, j.reputation, j.sessions, j.cancel_rate, 0
FROM JSON_TABLE(@demo_volunteers, '$[*]' COLUMNS (
    id VARCHAR(36) PATH '$.id',
    email VARCHAR(150) PATH '$.email',
    phone VARCHAR(20) PATH '$.phone',
    full_name VARCHAR(150) PATH '$.fullName',
    dob DATE PATH '$.dob',
    region VARCHAR(200) PATH '$.region',
    occupation VARCHAR(150) PATH '$.occupation',
    languages VARCHAR(255) PATH '$.languages',
    bio TEXT PATH '$.bio',
    reputation DOUBLE PATH '$.reputation',
    sessions INT PATH '$.sessions',
    cancel_rate DOUBLE PATH '$.cancelRate'
)) AS j
WHERE NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = UUID_TO_BIN(j.id)
       OR u.email = j.email COLLATE utf8mb4_unicode_ci
       OR u.phone = j.phone COLLATE utf8mb4_unicode_ci
);

-- Gan role tuong ung cho cac tai khoan demo moi tao.
INSERT INTO user_role (id, user_id, role_id, assigned_at)
SELECT UUID_TO_BIN(UUID()), u.id, r.role_id, NOW()
FROM JSON_TABLE(@demo_orgs, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS j
JOIN users u ON u.email = j.email COLLATE utf8mb4_unicode_ci
JOIN role r ON r.role_code = 'ROLE_ORGANIZATION'
WHERE NOT EXISTS (
    SELECT 1 FROM user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.role_id
);

INSERT INTO user_role (id, user_id, role_id, assigned_at)
SELECT UUID_TO_BIN(UUID()), u.id, r.role_id, NOW()
FROM JSON_TABLE(@demo_volunteers, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS j
JOIN users u ON u.email = j.email COLLATE utf8mb4_unicode_ci
JOIN role r ON r.role_code = 'ROLE_USER'
WHERE NOT EXISTS (
    SELECT 1 FROM user_role ur WHERE ur.user_id = u.id AND ur.role_id = r.role_id
);

-- Khoi tao vi 5.0 TC va giao dich BONUS khoi dau cho 7 tai khoan demo (khop so cai).
INSERT INTO wallet (
    id, created_at, updated_at, user_id, balance, held_amount, total_earned, total_used
)
SELECT UUID_TO_BIN(UUID()), DATE_SUB(NOW(), INTERVAL 15 DAY), NOW(), u.id, 5.0, 0.0, 5.0, 0.0
FROM (
    SELECT email FROM JSON_TABLE(@demo_orgs, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS o
    UNION ALL
    SELECT email FROM JSON_TABLE(@demo_volunteers, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS v
) AS accounts
JOIN users u ON u.email = accounts.email COLLATE utf8mb4_unicode_ci
WHERE NOT EXISTS (SELECT 1 FROM wallet w WHERE w.user_id = u.id);

INSERT INTO wallet_transaction (
    id, created_at, updated_at, wallet_id, appointment_id, type, amount,
    balance_after, description, reference_type, reference_id, idempotency_key
)
SELECT
    UUID_TO_BIN(UUID()), DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_SUB(NOW(), INTERVAL 15 DAY),
    w.id, NULL, 'BONUS', 5.0, 5.0,
    'Tặng 5 Time Credit khởi đầu khi tham gia HourLink', 'DEMO_COMMUNITY_SIGNUP', u.id,
    CONCAT('DEMO_COMMUNITY_SIGNUP:', accounts.email COLLATE utf8mb4_unicode_ci)
FROM (
    SELECT email FROM JSON_TABLE(@demo_orgs, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS o
    UNION ALL
    SELECT email FROM JSON_TABLE(@demo_volunteers, '$[*]' COLUMNS (email VARCHAR(150) PATH '$.email')) AS v
) AS accounts
JOIN users u ON u.email = accounts.email COLLATE utf8mb4_unicode_ci
JOIN wallet w ON w.user_id = u.id
WHERE NOT EXISTS (
    SELECT 1 FROM wallet_transaction wt
    WHERE wt.idempotency_key = CONCAT('DEMO_COMMUNITY_SIGNUP:', accounts.email COLLATE utf8mb4_unicode_ci)
);

-- --------------------------------------------------------------------------
-- 3. 8 hoat dong cong dong (5 OPEN, 1 CLOSED cho xac nhan, 1 COMPLETED, 1 CANCELLED)
-- --------------------------------------------------------------------------
INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000001'),
    DATE_SUB(NOW(), INTERVAL 2 DAY), NOW(),
    u.id,
    'Chiến dịch nhặt rác & phân loại nhựa công viên Tao Đàn',
    'Cùng thu gom, phân loại rác tái chế và truyền thông giảm nhựa dùng một lần tại khu vực công viên Tao Đàn. Ban tổ chức chuẩn bị sẵn găng tay, bao rác và nước uống.',
    'Cổng chính Công viên Tao Đàn, Quận 1, TP. HCM',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 3 DAY), '08:00:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 3 DAY), '11:00:00'),
    30, 3.0, 'OPEN'
FROM users u
WHERE u.email = 'org.xanh@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000001'));

INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'),
    DATE_SUB(NOW(), INTERVAL 2 DAY), NOW(),
    u.id,
    'Workshop miễn phí: Dựng REST API Spring Boot & Docker',
    'Buổi thực hành trực tuyến xây dựng REST API có JWT, migration Flyway và đóng gói Docker Compose. Phù hợp cho sinh viên đang làm đồ án hoặc mới bắt đầu backend.',
    'Online qua Google Meet (link gửi trong nhóm chat)',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 5 DAY), '19:00:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 5 DAY), '21:00:00'),
    50, 2.0, 'OPEN'
FROM users u
WHERE u.email = 'org.techclub@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'));

INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000003'),
    DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
    u.id,
    'Quyên góp & phân loại sách giáo khoa cho thư viện vùng cao',
    'Kiểm tra, bọc lại và đóng thùng sách giáo khoa, truyện thiếu nhi để gửi tặng 3 điểm trường tiểu học miền núi. Mỗi giờ hỗ trợ được quy đổi tương ứng 1 TC.',
    'Nhà văn hóa Sinh viên Đà Nẵng, Hải Châu',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 7 DAY), '08:30:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 7 DAY), '11:30:00'),
    20, 3.0, 'OPEN'
FROM users u
WHERE u.email = 'org.trithuc@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000003'));

INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'),
    DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
    u.id,
    'Chạy bộ thiện nguyện 5km gây quỹ học bổng sinh viên',
    'Hỗ trợ hậu cần đường chạy, trạm nước và đồng hành cổ vũ người chạy cự ly 5km nhằm gây quỹ học bổng vượt khó cho sinh viên năm nhất.',
    'Công viên Sala, TP. Thủ Đức, TP. HCM',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 10 DAY), '06:00:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 10 DAY), '08:00:00'),
    40, 2.0, 'OPEN'
FROM users u
WHERE u.email = 'org.suckhoe@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'));

INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000005'),
    NOW(), NOW(),
    u.id,
    'Review CV & luyện phỏng vấn thử cho sinh viên năm cuối',
    'Chương trình chia sẻ 1-1 và theo nhóm nhỏ cùng các anh chị HR và Tech Lead giúp sinh viên chỉnh sửa CV, portfolio và trả lời câu hỏi phỏng vấn thực tế.',
    'Online qua Jitsi Meet (không giới hạn chỗ)',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 14 DAY), '14:00:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 14 DAY), '16:30:00'),
    NULL, 2.5, 'OPEN'
FROM users u
WHERE u.email = 'org.trithuc@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000005'));

-- CLOSED & da ket thuc nhung con nguoi REGISTERED de test nop minh chung + xac nhan cong TC (US-37, US-38).
INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000006'),
    DATE_SUB(NOW(), INTERVAL 5 DAY), NOW(),
    u.id,
    'Mentoring sửa bug đồ án React Native & Spring Boot',
    'Phiên hỗ trợ sửa lỗi trực tiếp cho các nhóm sinh viên đang hoàn thiện đồ án cuối kỳ. Hoạt động đã kết thúc, chờ tổ chức xác nhận số giờ và cộng Time Credit.',
    'Phòng Lab B302 & Online song song, Hà Nội',
    TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '19:00:00'),
    TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '21:00:00'),
    25, 2.0, 'CLOSED'
FROM users u
WHERE u.email = 'org.techclub@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000006'));

-- COMPLETED: 2 tinh nguyen vien CONFIRMED (da cong 3.0 TC khop so cai) + 1 ABSENT.
INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'),
    DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY),
    u.id,
    'Trồng 100 cây xanh ven kênh Nhiêu Lộc',
    'Phối hợp cùng địa phương trồng mới 100 cây xanh và lắp đặt bảng thông điệp giữ gìn vệ sinh ven kênh. Toàn bộ tình nguyện viên đã được đối soát và cộng Time Credit.',
    'Đường Hoàng Sa, Quận Phú Nhuận, TP. HCM',
    TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 4 DAY), '07:30:00'),
    TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 4 DAY), '10:30:00'),
    30, 3.0, 'COMPLETED'
FROM users u
WHERE u.email = 'org.xanh@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'));

-- CANCELLED: de du 4 trang thai bo loc tren ADMIN Web.
INSERT INTO community_activity (
    id, created_at, updated_at, organizer_id, title, description, location,
    start_time, end_time, max_participants, credit_reward, status
)
SELECT
    UUID_TO_BIN('d0050000-0000-4000-8000-000000000008'),
    DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY),
    u.id,
    'Buổi tập Yoga ngoài trời sáng Chủ nhật (Tạm hoãn do thời tiết)',
    'Buổi tập Yoga miễn phí ngoài trời tạm hủy do dự báo mưa lớn. Ban tổ chức sẽ cập nhật lịch mới vào tuần sau.',
    'Công viên Bờ sông Sài Gòn, TP. Thủ Đức',
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 6 DAY), '08:00:00'),
    TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 6 DAY), '10:00:00'),
    20, 2.0, 'CANCELLED'
FROM users u
WHERE u.email = 'org.suckhoe@hourlink.vn'
  AND NOT EXISTS (SELECT 1 FROM community_activity WHERE id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000008'));

-- --------------------------------------------------------------------------
-- 4. 12 ban ghi nguoi tham gia (activity_participant)
-- --------------------------------------------------------------------------
-- OPEN ...001 (2 REGISTERED)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000001'), DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000001'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen1@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000001')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000001') AND ap.user_id = u.id)
  );

INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000002'), DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000001'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen3@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000002')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000001') AND ap.user_id = u.id)
  );

-- OPEN ...002 (2 REGISTERED)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000003'), DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen1@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000003')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000002') AND ap.user_id = u.id)
  );

INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000004'), DATE_SUB(NOW(), INTERVAL 1 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen2@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000004')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000002') AND ap.user_id = u.id)
  );

-- OPEN ...003 (1 REGISTERED)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000005'), NOW(), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000003'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen2@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000005')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000003') AND ap.user_id = u.id)
  );

-- OPEN ...004 (1 REGISTERED)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000006'), NOW(), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen3@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000006')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000004') AND ap.user_id = u.id)
  );

-- CLOSED ...006 (2 REGISTERED cho to chuc xac nhan US-37/US-38)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000007'), DATE_SUB(NOW(), INTERVAL 3 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000006'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen1@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000007')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000006') AND ap.user_id = u.id)
  );

INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000008'), DATE_SUB(NOW(), INTERVAL 3 DAY), NOW(),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000006'), u.id, 'REGISTERED', NULL, NULL, NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen2@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000008')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000006') AND ap.user_id = u.id)
  );

-- COMPLETED ...007 (2 CONFIRMED + 1 ABSENT)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000009'), DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'), u.id, 'CONFIRMED',
       3.0, 'Tham gia đầy đủ và hỗ trợ điều phối nhóm', DATE_SUB(NOW(), INTERVAL 3 DAY), b'1'
FROM users u WHERE u.email = 'demo.tinhnguyen1@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000009')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000007') AND ap.user_id = u.id)
  );

INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000010'), DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'), u.id, 'CONFIRMED',
       3.0, 'Hoàn thành tốt chỉ tiêu trồng cây của nhóm', DATE_SUB(NOW(), INTERVAL 3 DAY), b'1'
FROM users u WHERE u.email = 'demo.tinhnguyen2@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000010')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000007') AND ap.user_id = u.id)
  );

INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000011'), DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'), u.id, 'ABSENT',
       NULL, 'Bận đột xuất, đã báo trước với ban tổ chức', NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen3@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000011')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000007') AND ap.user_id = u.id)
  );

-- CANCELLED ...008 (1 CANCELLED)
INSERT INTO activity_participant (
    id, created_at, updated_at, activity_id, user_id, status,
    actual_hours, confirm_note, confirmed_at, credit_awarded
)
SELECT UUID_TO_BIN('d0060000-0000-4000-8000-000000000012'), DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY),
       UUID_TO_BIN('d0050000-0000-4000-8000-000000000008'), u.id, 'CANCELLED',
       NULL, 'Hoạt động đã bị tổ chức hủy', NULL, b'0'
FROM users u WHERE u.email = 'demo.tinhnguyen3@hourlink.vn'
  AND NOT EXISTS (
      SELECT 1 FROM activity_participant ap
      WHERE ap.id = UUID_TO_BIN('d0060000-0000-4000-8000-000000000012')
         OR (ap.activity_id = UUID_TO_BIN('d0050000-0000-4000-8000-000000000008') AND ap.user_id = u.id)
  );

-- --------------------------------------------------------------------------
-- 5. Dong bo cong Time Credit & so cai giao dich cho luot CONFIRMED (US-38)
--    Idempotency key khop chuan WalletService.addCommunityCredit
-- --------------------------------------------------------------------------
UPDATE wallet w
JOIN activity_participant ap ON ap.user_id = w.user_id
SET w.balance = w.balance + ap.actual_hours,
    w.total_earned = w.total_earned + ap.actual_hours,
    w.updated_at = NOW()
WHERE ap.id IN (
    UUID_TO_BIN('d0060000-0000-4000-8000-000000000009'),
    UUID_TO_BIN('d0060000-0000-4000-8000-000000000010')
)
  AND ap.status = 'CONFIRMED'
  AND ap.actual_hours IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM wallet_transaction wt
      WHERE wt.idempotency_key = CONCAT('COMMUNITY_PARTICIPANT:', LOWER(BIN_TO_UUID(ap.id)))
  );

INSERT INTO wallet_transaction (
    id, created_at, updated_at, wallet_id, appointment_id, type, amount,
    balance_after, description, reference_type, reference_id, idempotency_key
)
SELECT
    UUID_TO_BIN(UUID()),
    COALESCE(ap.confirmed_at, NOW()),
    COALESCE(ap.confirmed_at, NOW()),
    w.id,
    NULL,
    'BONUS',
    ap.actual_hours,
    w.balance,
    CONCAT('Tham gia hoạt động cộng đồng: ', a.title, ' (', FORMAT(ap.actual_hours, 1), ' giờ)'),
    'COMMUNITY_ACTIVITY',
    a.id,
    CONCAT('COMMUNITY_PARTICIPANT:', LOWER(BIN_TO_UUID(ap.id)))
FROM activity_participant ap
JOIN community_activity a ON a.id = ap.activity_id
JOIN wallet w ON w.user_id = ap.user_id
WHERE ap.id IN (
    UUID_TO_BIN('d0060000-0000-4000-8000-000000000009'),
    UUID_TO_BIN('d0060000-0000-4000-8000-000000000010')
)
  AND ap.status = 'CONFIRMED'
  AND ap.actual_hours IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM wallet_transaction wt
      WHERE wt.idempotency_key = CONCAT('COMMUNITY_PARTICIPANT:', LOWER(BIN_TO_UUID(ap.id)))
  );

-- --------------------------------------------------------------------------
-- 6. 6 ban ghi theo doi to chuc hop le (community_organization_follow)
-- --------------------------------------------------------------------------
SET @demo_follows = JSON_ARRAY(
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000001', 'follower', 'demo.tinhnguyen1@hourlink.vn', 'org', 'org.xanh@hourlink.vn'),
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000002', 'follower', 'demo.tinhnguyen1@hourlink.vn', 'org', 'org.techclub@hourlink.vn'),
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000003', 'follower', 'demo.tinhnguyen2@hourlink.vn', 'org', 'org.techclub@hourlink.vn'),
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000004', 'follower', 'demo.tinhnguyen2@hourlink.vn', 'org', 'org.trithuc@hourlink.vn'),
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000005', 'follower', 'demo.tinhnguyen3@hourlink.vn', 'org', 'org.xanh@hourlink.vn'),
    JSON_OBJECT('id', 'd0070000-0000-4000-8000-000000000006', 'follower', 'demo.tinhnguyen3@hourlink.vn', 'org', 'org.trithuc@hourlink.vn')
);

INSERT INTO community_organization_follow (
    id, created_at, updated_at, follower_id, organization_id
)
SELECT
    UUID_TO_BIN(j.id), DATE_SUB(NOW(), INTERVAL 2 DAY), NOW(), f.id, o.id
FROM JSON_TABLE(@demo_follows, '$[*]' COLUMNS (
    id VARCHAR(36) PATH '$.id',
    follower VARCHAR(150) PATH '$.follower',
    org VARCHAR(150) PATH '$.org'
)) AS j
JOIN users f ON f.email = j.follower COLLATE utf8mb4_unicode_ci AND f.is_deleted = 0
JOIN users o ON o.email = j.org COLLATE utf8mb4_unicode_ci AND o.is_deleted = 0
WHERE f.id <> o.id
  AND EXISTS (SELECT 1 FROM community_activity ca WHERE ca.organizer_id = o.id)
  AND NOT EXISTS (
      SELECT 1 FROM community_organization_follow cf
      WHERE cf.id = UUID_TO_BIN(j.id)
         OR (cf.follower_id = f.id AND cf.organization_id = o.id)
  );

COMMIT;

-- --------------------------------------------------------------------------
-- Ket qua kiem tra sau khi seed
-- --------------------------------------------------------------------------
SELECT 'COMMUNITY_SUMMARY' AS report,
       (SELECT COUNT(*) FROM community_activity WHERE status = 'OPEN') AS open_cnt,
       (SELECT COUNT(*) FROM community_activity WHERE status = 'CLOSED') AS closed_cnt,
       (SELECT COUNT(*) FROM community_activity WHERE status = 'COMPLETED') AS completed_cnt,
       (SELECT COUNT(*) FROM community_activity WHERE status = 'CANCELLED') AS cancelled_cnt,
       (SELECT COUNT(*) FROM activity_participant) AS participant_cnt,
       (SELECT COUNT(*) FROM community_organization_follow) AS follow_cnt;

SELECT 'INTEGRITY_CHECK' AS report,
       (SELECT COUNT(*) FROM user_role ur LEFT JOIN role r ON r.role_id = ur.role_id WHERE r.role_id IS NULL) AS orphan_user_roles,
       (SELECT COUNT(*) FROM users u
          WHERE u.is_deleted = 0 AND u.user_type = 'organization'
            AND NOT EXISTS (
                SELECT 1 FROM user_role ur JOIN role r ON r.role_id = ur.role_id
                WHERE ur.user_id = u.id AND r.role_code IN ('ROLE_ORGANIZATION', 'ROLE_ADMIN')
            )) AS orgs_missing_role,
       (SELECT COUNT(*) FROM wallet w
          WHERE ABS((w.balance + w.held_amount) - (w.total_earned - w.total_used)) > 0.0001) AS wallet_mismatches;
