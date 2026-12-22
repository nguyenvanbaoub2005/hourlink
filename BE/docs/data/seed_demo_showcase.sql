-- ============================================================================
-- HourLink - Seed du lieu trinh dien (Showcase) cho cac tinh nang nang cao
-- MySQL 8.0+ | Idempotent 100% | Khong gay lech vi (INVARIANT_MISMATCH = 0)
--
-- Chay sau: seed_demo_balanced.sql -> seed_demo_community.sql -> seed_demo_availability.sql
-- Noi dung:
--   1. 8 buoi hoc COMPLETED rai deu 4 tuan lien tiep (co chuoi Follow-up 2 buoi)
--      -> demo.khoa@hourlink.vn co Streak 4 tuan, du dieu kien nhan thuong nhiem vu tuan.
--   2. 2 buoi hoc UPCOMING (1 Online Jitsi, 1 Offline Ha Noi) co HOLD 1.0 TC dung so cai.
--   3. 2 buoi hoc DISPUTED + 2 ban ghi dispute OPEN co HOLD dung so cai
--      -> ADMIN Web co san tranh chap de phan xu nguyen tu ngay khi demo.
--   4. 7 bai tap assignment + 5 bai nop submission (3 PASSED tang diem 7.5 -> 8.5 -> 9.4,
--      1 NEEDS_REVISION, 1 SUBMITTED cho AI Co-pilot cham, 2 ASSIGNED sap den han).
--   5. 1 ban ghi user_quest_claim (+0.5 TC BONUS) cho demo.baongoc (de trong cho demo.khoa
--      bam nhan truc tiep khi trinh dien).
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+07:00';

DROP PROCEDURE IF EXISTS hourlink_seed_showcase;
DELIMITER $$
CREATE PROCEDURE hourlink_seed_showcase()
BEGIN
    DECLARE v_demo_count INT DEFAULT 0;
    DECLARE v_week_start DATE;
    DECLARE v_period_key VARCHAR(20);

    DECLARE v_khoa BINARY(16);
    DECLARE v_baongoc BINARY(16);
    DECLARE v_khanhlinh BINARY(16);
    DECLARE v_thuhuong BINARY(16);
    DECLARE v_giahan BINARY(16);
    DECLARE v_ducanh BINARY(16);
    DECLARE v_quocbao BINARY(16);
    DECLARE v_ngocmai BINARY(16);
    DECLARE v_minhduc BINARY(16);
    DECLARE v_thaovy BINARY(16);
    DECLARE v_tuankiet BINARY(16);
    DECLARE v_haiyen BINARY(16);

    DECLARE v_sk_khoa BINARY(16);
    DECLARE v_sk_baongoc BINARY(16);
    DECLARE v_sk_khanhlinh BINARY(16);
    DECLARE v_sk_thuhuong BINARY(16);
    DECLARE v_sk_giahan BINARY(16);
    DECLARE v_sk_quocbao BINARY(16);
    DECLARE v_sk_ngocmai BINARY(16);
    DECLARE v_sk_minhduc BINARY(16);
    DECLARE v_sk_tuankiet BINARY(16);

    SELECT COUNT(*) INTO v_demo_count
    FROM users
    WHERE email IN (
        'demo.khoa@hourlink.vn', 'demo.baongoc@hourlink.vn',
        'demo.khanhlinh@hourlink.vn', 'demo.thuhuong@hourlink.vn',
        'demo.giahan@hourlink.vn', 'demo.ducanh@hourlink.vn',
        'demo.quocbao@hourlink.vn', 'demo.ngocmai@hourlink.vn',
        'demo.minhduc@hourlink.vn', 'demo.thaovy@hourlink.vn',
        'demo.tuankiet@hourlink.vn', 'demo.haiyen@hourlink.vn'
    );

    IF v_demo_count < 12 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Vui long chay seed_demo_balanced.sql truoc seed_demo_showcase.sql';
    END IF;

    SET v_week_start = DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY);
    SET v_period_key = DATE_FORMAT(v_week_start, '%x-W%v');

    SELECT id INTO v_khoa FROM users WHERE email = 'demo.khoa@hourlink.vn' LIMIT 1;
    SELECT id INTO v_baongoc FROM users WHERE email = 'demo.baongoc@hourlink.vn' LIMIT 1;
    SELECT id INTO v_khanhlinh FROM users WHERE email = 'demo.khanhlinh@hourlink.vn' LIMIT 1;
    SELECT id INTO v_thuhuong FROM users WHERE email = 'demo.thuhuong@hourlink.vn' LIMIT 1;
    SELECT id INTO v_giahan FROM users WHERE email = 'demo.giahan@hourlink.vn' LIMIT 1;
    SELECT id INTO v_ducanh FROM users WHERE email = 'demo.ducanh@hourlink.vn' LIMIT 1;
    SELECT id INTO v_quocbao FROM users WHERE email = 'demo.quocbao@hourlink.vn' LIMIT 1;
    SELECT id INTO v_ngocmai FROM users WHERE email = 'demo.ngocmai@hourlink.vn' LIMIT 1;
    SELECT id INTO v_minhduc FROM users WHERE email = 'demo.minhduc@hourlink.vn' LIMIT 1;
    SELECT id INTO v_thaovy FROM users WHERE email = 'demo.thaovy@hourlink.vn' LIMIT 1;
    SELECT id INTO v_tuankiet FROM users WHERE email = 'demo.tuankiet@hourlink.vn' LIMIT 1;
    SELECT id INTO v_haiyen FROM users WHERE email = 'demo.haiyen@hourlink.vn' LIMIT 1;

    SELECT id INTO v_sk_khoa FROM skill WHERE user_id = v_khoa AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_baongoc FROM skill WHERE user_id = v_baongoc AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_khanhlinh FROM skill WHERE user_id = v_khanhlinh AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_thuhuong FROM skill WHERE user_id = v_thuhuong AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_giahan FROM skill WHERE user_id = v_giahan AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_quocbao FROM skill WHERE user_id = v_quocbao AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_ngocmai FROM skill WHERE user_id = v_ngocmai AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_minhduc FROM skill WHERE user_id = v_minhduc AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;
    SELECT id INTO v_sk_tuankiet FROM skill WHERE user_id = v_tuankiet AND status = 'VISIBLE' ORDER BY created_at LIMIT 1;

    -- ------------------------------------------------------------------------
    -- 1. 8 buoi hoc COMPLETED (4 tuan lien tiep cho demo.khoa + chuoi Follow-up)
    -- ------------------------------------------------------------------------
    INSERT INTO appointment (
        id, created_at, updated_at, appointment_date, start_time, end_time,
        meeting_type, location_or_link, status, time_credit_amount, title,
        description, provider_id, receiver_id, skill_id, session_number, previous_appointment_id
    )
    SELECT * FROM (
        SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000001') AS id,
            UTC_TIMESTAMP(6) AS ca, UTC_TIMESTAMP(6) AS ua,
            DATE_SUB(v_week_start, INTERVAL 21 DAY) AS ad,
            TIME('19:00:00') AS st, TIME('20:00:00') AS et,
            'ONLINE' AS mt, 'https://meet.jit.si/hourlink-demo-spring-1' AS loc,
            'COMPLETED' AS stat, 1.0 AS tc,
            'Xây dựng REST API Spring Boot (Buổi 1)' AS title,
            'Thiết kế controller, service, DTO và xử lý lỗi tập trung.' AS descr,
            v_khoa AS pid, v_baongoc AS rid, v_sk_khoa AS sid, 1 AS snum, NULL AS prev_id
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(v_week_start, INTERVAL 14 DAY), TIME('19:00:00'), TIME('20:00:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-rn-1',
            'COMPLETED', 1.0,
            'Làm quen Expo Router & State Management',
            'Xây dựng điều hướng đa tab và quản lý giao diện Dark Mode.',
            v_baongoc, v_khoa, v_sk_baongoc, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000003'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(v_week_start, INTERVAL 7 DAY), TIME('19:00:00'), TIME('20:30:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-spring-2',
            'COMPLETED', 1.5,
            'Xây dựng REST API Spring Boot (Buổi 2)',
            'Hoàn thiện JWT, phân quyền Role và viết unit test JUnit.',
            v_khoa, v_baongoc, v_sk_khoa, 2, UUID_TO_BIN('d0050000-0000-4000-8000-000000000001')
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            v_week_start, TIME('08:30:00'), TIME('09:30:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-interview-en',
            'COMPLETED', 1.0,
            'Luyện tiếng Anh phỏng vấn Backend',
            'Mock interview giới thiệu dự án HourLink và xử lý tình huống.',
            v_khanhlinh, v_khoa, v_sk_khanhlinh, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000005'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 10 DAY), TIME('18:30:00'), TIME('19:30:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-japanese',
            'COMPLETED', 1.0,
            'Luyện hội thoại tiếng Nhật N3',
            'Thực hành mẫu câu phỏng vấn và đọc hiểu ngắn.',
            v_thuhuong, v_giahan, v_sk_thuhuong, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000006'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 6 DAY), TIME('15:00:00'), TIME('16:00:00'),
            'OFFLINE', 'Thư viện Đà Nẵng, Hải Châu',
            'COMPLETED', 1.0,
            'Phương pháp ghi chép & ôn tập chủ động',
            'Áp dụng Active Recall và lập lịch học theo tuần.',
            v_ngocmai, v_ducanh, v_sk_ngocmai, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000007'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 4 DAY), TIME('19:30:00'), TIME('20:30:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-guitar',
            'COMPLETED', 1.0,
            'Hợp âm cơ bản & quạt chả Guitar',
            'Tập vòng hợp âm C - G - Am - F và giữ nhịp.',
            v_tuankiet, v_haiyen, v_sk_tuankiet, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000008'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 2 DAY), TIME('17:30:00'), TIME('18:30:00'),
            'OFFLINE', 'Công viên Tao Đàn, Quận 1, TP. HCM',
            'COMPLETED', 1.0,
            'Tư vấn lộ trình tập luyện tại nhà',
            'Xây dựng bài tập giãn cơ và cardio 30 phút mỗi ngày.',
            v_minhduc, v_thaovy, v_sk_minhduc, 1, NULL
        -- 2 buoi UPCOMING cho demo.khoa
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000009'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_ADD(CURDATE(), INTERVAL 1 DAY), TIME('19:00:00'), TIME('20:00:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-figma-ux',
            'UPCOMING', 1.0,
            'Review wireframe Dashboard bằng Figma',
            'Đánh giá luồng trải nghiệm màn Khám phá và tối ưu màu Dark Mode.',
            v_giahan, v_khoa, v_sk_giahan, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000010'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_ADD(CURDATE(), INTERVAL 2 DAY), TIME('09:30:00'), TIME('10:30:00'),
            'OFFLINE', 'Thư viện Tạ Quang Bửu, Hà Nội',
            'UPCOMING', 1.0,
            'Tối ưu hiệu năng truy vấn MySQL',
            'Thực hành EXPLAIN, đánh index tổng hợp và kiểm tra N+1.',
            v_khoa, v_haiyen, v_sk_khoa, 1, NULL
        -- 2 buoi DISPUTED san sang cho ADMIN phan xu
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000011'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 1 DAY), TIME('19:00:00'), TIME('20:30:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-dispute-1',
            'DISPUTED', 1.5,
            'Lập kế hoạch Digital Marketing 30 ngày',
            'Tranh chấp do gián đoạn mạng giữa buổi học.',
            v_quocbao, v_ducanh, v_sk_quocbao, 1, NULL
        UNION ALL SELECT
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000012'), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            DATE_SUB(CURDATE(), INTERVAL 2 DAY), TIME('14:00:00'), TIME('15:00:00'),
            'ONLINE', 'https://meet.jit.si/hourlink-demo-dispute-2',
            'DISPUTED', 1.0,
            'Tập luyện phục hồi cột sống văn phòng',
            'Tranh chấp do mentor vào phòng học trễ 35 phút.',
            v_minhduc, v_thaovy, v_sk_minhduc, 1, NULL
    ) AS seed_appts
    WHERE NOT EXISTS (
        SELECT 1 FROM appointment a WHERE a.id = seed_appts.id
    );

    -- ------------------------------------------------------------------------
    -- 2. 2 ban ghi dispute OPEN (khop 1-1 voi 2 buoi DISPUTED)
    -- ------------------------------------------------------------------------
    INSERT INTO dispute (
        id, created_at, updated_at, appointment_id, opened_by, reason, status
    )
    SELECT * FROM (
        SELECT
            UUID_TO_BIN('d0060000-0000-4000-8000-000000000001') AS id,
            UTC_TIMESTAMP(6) AS ca, UTC_TIMESTAMP(6) AS ua,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000011') AS aid,
            v_ducanh AS ob,
            'Kết nối mạng phía mentor bị gián đoạn giữa buổi khoảng 40 phút nên chỉ học được nửa nội dung. Đề nghị Admin xem xét chia đôi Time Credit (0.75 TC mỗi bên).' AS reason,
            'OPEN' AS st
        UNION ALL SELECT
            UUID_TO_BIN('d0060000-0000-4000-8000-000000000002'),
            UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000012'),
            v_thaovy,
            'Mentor vào phòng học muộn 35 phút so với lịch hẹn và chưa gửi trước nội dung bài tập chuẩn bị.',
            'OPEN'
    ) AS seed_disputes
    WHERE NOT EXISTS (
        SELECT 1 FROM dispute d WHERE d.appointment_id = seed_disputes.aid
    );

    -- ------------------------------------------------------------------------
    -- 3. Giao dich vi chuan so cai (EARN / SPEND / HOLD / BONUS) + idempotency
    -- ------------------------------------------------------------------------
    CALL hourlink_apply_showcase_tx(v_khoa,      'd0050000-0000-4000-8000-000000000001', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi Spring Boot (Buổi 1)', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0001');
    CALL hourlink_apply_showcase_tx(v_baongoc,   'd0050000-0000-4000-8000-000000000001', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi Spring Boot (Buổi 1)', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0001');

    CALL hourlink_apply_showcase_tx(v_baongoc,   'd0050000-0000-4000-8000-000000000002', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi Expo Router', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0002');
    CALL hourlink_apply_showcase_tx(v_khoa,      'd0050000-0000-4000-8000-000000000002', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi Expo Router', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0002');

    CALL hourlink_apply_showcase_tx(v_khoa,      'd0050000-0000-4000-8000-000000000003', 'EARN',  1.5, 'Nhận 1.5 TC hoàn thành buổi Spring Boot (Buổi 2)', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0003');
    CALL hourlink_apply_showcase_tx(v_baongoc,   'd0050000-0000-4000-8000-000000000003', 'SPEND', 1.5, 'Thanh toán 1.5 TC buổi Spring Boot (Buổi 2)', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0003');

    CALL hourlink_apply_showcase_tx(v_khanhlinh, 'd0050000-0000-4000-8000-000000000004', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi luyện phỏng vấn', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0004');
    CALL hourlink_apply_showcase_tx(v_khoa,      'd0050000-0000-4000-8000-000000000004', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi luyện phỏng vấn', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0004');

    CALL hourlink_apply_showcase_tx(v_thuhuong,  'd0050000-0000-4000-8000-000000000005', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi tiếng Nhật N3', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0005');
    CALL hourlink_apply_showcase_tx(v_giahan,    'd0050000-0000-4000-8000-000000000005', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi tiếng Nhật N3', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0005');

    CALL hourlink_apply_showcase_tx(v_ngocmai,   'd0050000-0000-4000-8000-000000000006', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi ôn tập chủ động', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0006');
    CALL hourlink_apply_showcase_tx(v_ducanh,    'd0050000-0000-4000-8000-000000000006', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi ôn tập chủ động', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0006');

    CALL hourlink_apply_showcase_tx(v_tuankiet,  'd0050000-0000-4000-8000-000000000007', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi Guitar cơ bản', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0007');
    CALL hourlink_apply_showcase_tx(v_haiyen,    'd0050000-0000-4000-8000-000000000007', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi Guitar cơ bản', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0007');

    CALL hourlink_apply_showcase_tx(v_minhduc,   'd0050000-0000-4000-8000-000000000008', 'EARN',  1.0, 'Nhận 1.0 TC hoàn thành buổi tư vấn tập luyện', 'APPOINTMENT', 'DEMO_SHOWCASE_EARN:d0050000-0008');
    CALL hourlink_apply_showcase_tx(v_thaovy,    'd0050000-0000-4000-8000-000000000008', 'SPEND', 1.0, 'Thanh toán 1.0 TC buổi tư vấn tập luyện', 'APPOINTMENT', 'DEMO_SHOWCASE_SPEND:d0050000-0008');

    -- HOLD cho 2 buoi UPCOMING
    CALL hourlink_apply_showcase_tx(v_khoa,      'd0050000-0000-4000-8000-000000000009', 'HOLD',  1.0, 'Tạm giữ 1.0 TC cho buổi Review wireframe Figma', 'APPOINTMENT', 'DEMO_SHOWCASE_HOLD:d0050000-0009');
    CALL hourlink_apply_showcase_tx(v_haiyen,    'd0050000-0000-4000-8000-000000000010', 'HOLD',  1.0, 'Tạm giữ 1.0 TC cho buổi tối ưu MySQL', 'APPOINTMENT', 'DEMO_SHOWCASE_HOLD:d0050000-0010');

    -- HOLD cho 2 buoi DISPUTED (de Admin phan xu nguyen tu)
    CALL hourlink_apply_showcase_tx(v_ducanh,    'd0050000-0000-4000-8000-000000000011', 'HOLD',  1.5, 'Tạm giữ 1.5 TC chờ phân xử tranh chấp Digital Marketing', 'APPOINTMENT', 'DEMO_SHOWCASE_HOLD:d0050000-0011');
    CALL hourlink_apply_showcase_tx(v_thaovy,    'd0050000-0000-4000-8000-000000000012', 'HOLD',  1.0, 'Tạm giữ 1.0 TC chờ phân xử tranh chấp tập luyện', 'APPOINTMENT', 'DEMO_SHOWCASE_HOLD:d0050000-0012');

    -- ------------------------------------------------------------------------
    -- 4. 7 bai tap assignment (du trang thai cho Analytics & AI Co-pilot)
    -- ------------------------------------------------------------------------
    INSERT INTO assignment (
        id, created_at, updated_at, allow_late_submission, assignment_type, attempt_count,
        is_deleted, description, due_at, grading_mode, latest_grade_label, latest_graded_at,
        latest_raw_score, latest_score, latest_submitted_at, max_attempts, max_score,
        order_index, passing_score, is_required, status, title, version,
        appointment_id, learner_id, mentor_id
    )
    SELECT * FROM (
        SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000001') AS id,
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 14 DAY) AS ca, UTC_TIMESTAMP(6) AS ua,
            b'1' AS late, 'PRACTICE' AS atype, 1 AS att, b'0' AS del,
            'Dựng màn hình danh sách có hỗ trợ Light/Dark Mode bằng useTheme().' AS descr,
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 12 DAY) AS due, 'TOTAL_SCORE' AS gmode,
            'Khá' AS glbl, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 12 DAY) AS gat,
            7.50 AS rscore, 7.50 AS score, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 13 DAY) AS sat,
            3 AS matt, 10.00 AS mscore, 1 AS oidx, 6.00 AS pscore, b'1' AS req,
            'PASSED' AS stat, 'Xây dựng màn hình Dark Mode cơ bản' AS title, 0 AS ver,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000002') AS aid,
            v_khoa AS lid, v_baongoc AS mid
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000002'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 10 DAY), UTC_TIMESTAMP(6),
            b'1', 'PRACTICE', 1, b'0',
            'Tạo custom hook fetch dữ liệu có trạng thái loading/empty/error rõ ràng.',
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 8 DAY), 'TOTAL_SCORE',
            'Giỏi', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 8 DAY),
            8.50, 8.50, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 9 DAY),
            3, 10.00, 2, 6.00, b'1',
            'PASSED', 'Tối ưu luồng gọi API & xử lý lỗi Expo', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000002'),
            v_khoa, v_baongoc
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000003'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 3 DAY), UTC_TIMESTAMP(6),
            b'1', 'ASSESSMENT', 1, b'0',
            'Ghi âm phần giới thiệu dự án HourLink trong 2 phút bằng tiếng Anh theo cấu trúc STAR.',
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 DAY), 'TOTAL_SCORE',
            'Xuất sắc', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 DAY),
            9.40, 9.40, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY),
            2, 10.00, 1, 7.00, b'1',
            'PASSED', 'Pitching dự án HourLink bằng tiếng Anh', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'),
            v_khoa, v_khanhlinh
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000004'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 4 DAY), UTC_TIMESTAMP(6),
            b'1', 'PRACTICE', 1, b'0',
            'Viết 5 câu trả lời ngắn cho nhóm câu hỏi System Design (rate limit, caching, queue).',
            DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 2 DAY), 'TOTAL_SCORE',
            'Cần cải thiện', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY),
            5.80, 5.80, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 3 DAY),
            3, 10.00, 2, 7.00, b'1',
            'NEEDS_REVISION', 'Trả lời câu hỏi System Design tiếng Anh', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'),
            v_khoa, v_khanhlinh
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000005'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY), UTC_TIMESTAMP(6),
            b'1', 'ASSESSMENT', 1, b'0',
            'Viết Spring Boot GlobalExceptionHandler kèm unit test cho các mã lỗi 400/403/404.',
            DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 1 DAY), 'TOTAL_SCORE',
            NULL, NULL,
            NULL, NULL, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 5 HOUR),
            3, 10.00, 1, 6.50, b'1',
            'SUBMITTED', 'Hoàn thiện Exception Handler & JUnit Test', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000003'),
            v_baongoc, v_khoa
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000006'),
            UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            b'1', 'PREPARATION', 0, b'0',
            'Chuẩn bị danh sách 5 câu hỏi phỏng vấn Behavioural khó nhất bạn từng gặp.',
            DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 1 DAY), 'TOTAL_SCORE',
            NULL, NULL, NULL, NULL, NULL,
            2, 10.00, 3, 6.00, b'1',
            'ASSIGNED', 'Chuẩn bị bộ câu hỏi Behavioural', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000004'),
            v_khoa, v_khanhlinh
        UNION ALL SELECT
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000007'),
            UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            b'1', 'PREPARATION', 0, b'0',
            'Chụp 3 màn hình khó thao tác nhất hiện tại để cùng review wireframe buổi tới.',
            DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 3 DAY), 'TOTAL_SCORE',
            NULL, NULL, NULL, NULL, NULL,
            2, 10.00, 1, 6.00, b'0',
            'ASSIGNED', 'Gửi ảnh wireframe cần góp ý UI/UX', 0,
            UUID_TO_BIN('d0050000-0000-4000-8000-000000000009'),
            v_khoa, v_giahan
    ) AS seed_asgn
    WHERE NOT EXISTS (
        SELECT 1 FROM assignment a WHERE a.id = seed_asgn.id
    );

    -- ------------------------------------------------------------------------
    -- 5. 5 bai nop assignment_submission (du lieu that cho Analytics & AI Co-pilot)
    -- ------------------------------------------------------------------------
    INSERT INTO assignment_submission (
        id, created_at, updated_at, attempt_no, content, grade_label, graded_at,
        improvements, is_late, mentor_feedback, raw_score, result_status, score,
        strengths, submission_link, submitted_at, assignment_id
    )
    SELECT * FROM (
        SELECT
            UUID_TO_BIN('d0080000-0000-4000-8000-000000000001') AS id,
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 13 DAY) AS ca, UTC_TIMESTAMP(6) AS ua,
            1 AS ano, 'Đã tách bảng màu light/dark và áp dụng useTheme() trên các component thẻ.' AS content,
            'Khá' AS glbl, DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 12 DAY) AS gat,
            'Cần kiểm tra thêm độ tương phản chữ phụ ở chế độ tối.' AS impr,
            b'0' AS late, 'Bố cục rõ ràng, code sạch và dễ tái sử dụng.' AS fb,
            7.50 AS rscore, 'PASSED' AS rstat, 7.50 AS score,
            'Cấu trúc theme gọn, chuyển chế độ mượt không giật.' AS str,
            'https://github.com/hourlink-demo/dark-mode-task' AS slink,
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 13 DAY) AS sat,
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000001') AS aid
        UNION ALL SELECT
            UUID_TO_BIN('d0080000-0000-4000-8000-000000000002'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 9 DAY), UTC_TIMESTAMP(6),
            1, 'Hoàn thành hook useSkillsSearch có AbortController, retry và empty state.',
            'Giỏi', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 8 DAY),
            'Có thể cache kết quả tìm kiếm ngắn hạn để tiết kiệm gọi API.',
            b'0', 'Xử lý biên rất tốt, không bị stale state khi đổi bộ lọc nhanh.',
            8.50, 'PASSED', 8.50,
            'Clean code, đặt tên biến rõ ràng, bắt lỗi đầy đủ.',
            'https://github.com/hourlink-demo/expo-api-hook',
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 9 DAY),
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000002')
        UNION ALL SELECT
            UUID_TO_BIN('d0080000-0000-4000-8000-000000000003'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY), UTC_TIMESTAMP(6),
            1, 'Bài nói 1m55s trình bày vấn đề Time Bank, kiến trúc BE/FE/AI và kết quả test.',
            'Xuất sắc', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 DAY),
            'Chú ý nhấn trọng âm từ chuyên ngành "idempotency" và "transaction".',
            b'0', 'Phát âm tự tin, mạch lạc, đúng cấu trúc STAR.',
            9.40, 'PASSED', 9.40,
            'Số liệu thực tế thuyết phục, tốc độ nói vừa phải.',
            'https://drive.google.com/file/d/demo-pitch-hourlink',
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY),
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000003')
        UNION ALL SELECT
            UUID_TO_BIN('d0080000-0000-4000-8000-000000000004'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 3 DAY), UTC_TIMESTAMP(6),
            1, 'Đã trả lời 5 câu hỏi về rate limit và cache Redis.',
            'Cần cải thiện', DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 2 DAY),
            'Cần giải thích rõ trade-off giữa consistency và latency khi chọn cache.',
            b'0', 'Ý chính đúng nhưng ví dụ thực tế còn hơi ngắn, bổ sung thêm sơ đồ nhé.',
            5.80, 'NEEDS_REVISION', 5.80,
            'Từ vựng chuyên ngành tốt, nắm được nguyên lý cơ bản.',
            NULL,
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 3 DAY),
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000004')
        UNION ALL SELECT
            UUID_TO_BIN('d0080000-0000-4000-8000-000000000005'),
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 5 HOUR), UTC_TIMESTAMP(6),
            1, 'Em đã thêm @RestControllerAdvice xử lý AppException, MethodArgumentNotValidException và viết 6 test JUnit MockMvc cho mã 400/403/404. Nhờ mentor góp ý cấu trúc JSON lỗi ạ.',
            NULL, NULL,
            NULL,
            b'0', NULL,
            NULL, 'SUBMITTED', NULL,
            NULL,
            'https://github.com/hourlink-demo/spring-exception-handler',
            DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 5 HOUR),
            UUID_TO_BIN('d0070000-0000-4000-8000-000000000005')
    ) AS seed_subs
    WHERE NOT EXISTS (
        SELECT 1 FROM assignment_submission s WHERE s.id = seed_subs.id
    );

    -- ------------------------------------------------------------------------
    -- 6. 1 quest claim mau cho demo.baongoc (de trong cho demo.khoa test live)
    -- ------------------------------------------------------------------------
    IF NOT EXISTS (
        SELECT 1 FROM user_quest_claim
        WHERE user_id = v_baongoc
          AND quest_code = 'COMPLETE_SESSION'
          AND period_key = v_period_key
    ) THEN
        INSERT INTO user_quest_claim (
            id, created_at, updated_at, user_id, quest_code, period_key, reward_tc, claimed_at
        ) VALUES (
            UUID_TO_BIN('d0090000-0000-4000-8000-000000000001'),
            UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
            v_baongoc, 'COMPLETE_SESSION', v_period_key, 0.5, UTC_TIMESTAMP(6)
        );
    END IF;

    CALL hourlink_apply_showcase_tx(
        v_baongoc, NULL, 'BONUS', 0.5,
        CONCAT('Thưởng nhiệm vụ tuần (', v_period_key, '): Hoàn thành 1 buổi học'),
        'QUEST_REWARD',
        CONCAT('DEMO_SHOWCASE_QUEST:', v_period_key, ':baongoc')
    );
END$$

DROP PROCEDURE IF EXISTS hourlink_apply_showcase_tx$$
CREATE PROCEDURE hourlink_apply_showcase_tx(
    IN p_user_id BINARY(16),
    IN p_appointment_id_str VARCHAR(36),
    IN p_type VARCHAR(20),
    IN p_amount DOUBLE,
    IN p_description TEXT,
    IN p_ref_type VARCHAR(50),
    IN p_idem_key VARCHAR(150)
)
BEGIN
    DECLARE v_wallet_id BINARY(16);
    DECLARE v_new_balance DOUBLE;
    DECLARE v_appt_bin BINARY(16);

    IF NOT EXISTS (
        SELECT 1 FROM wallet_transaction WHERE idempotency_key = p_idem_key
    ) THEN
        SELECT id INTO v_wallet_id FROM wallet WHERE user_id = p_user_id LIMIT 1;

        IF v_wallet_id IS NOT NULL THEN
            IF p_type = 'EARN' OR p_type = 'BONUS' THEN
                UPDATE wallet
                SET balance = ROUND(balance + p_amount, 2),
                    total_earned = ROUND(total_earned + p_amount, 2),
                    updated_at = UTC_TIMESTAMP(6)
                WHERE id = v_wallet_id;
            ELSEIF p_type = 'SPEND' THEN
                UPDATE wallet
                SET balance = ROUND(balance - p_amount, 2),
                    total_used = ROUND(total_used + p_amount, 2),
                    updated_at = UTC_TIMESTAMP(6)
                WHERE id = v_wallet_id;
            ELSEIF p_type = 'HOLD' THEN
                UPDATE wallet
                SET balance = ROUND(balance - p_amount, 2),
                    held_amount = ROUND(held_amount + p_amount, 2),
                    updated_at = UTC_TIMESTAMP(6)
                WHERE id = v_wallet_id;
            END IF;

            SELECT balance INTO v_new_balance FROM wallet WHERE id = v_wallet_id LIMIT 1;
            SET v_appt_bin = IF(p_appointment_id_str IS NULL, NULL, UUID_TO_BIN(p_appointment_id_str));

            INSERT INTO wallet_transaction (
                id, created_at, updated_at, wallet_id, appointment_id, type, amount,
                balance_after, description, reference_type, reference_id, idempotency_key
            ) VALUES (
                UUID_TO_BIN(UUID()), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6),
                v_wallet_id, v_appt_bin, p_type, p_amount,
                v_new_balance, p_description, p_ref_type,
                IF(v_appt_bin IS NULL, p_user_id, v_appt_bin), p_idem_key
            );
        END IF;
    END IF;
END$$
DELIMITER ;

START TRANSACTION;
CALL hourlink_seed_showcase();
COMMIT;

DROP PROCEDURE IF EXISTS hourlink_seed_showcase;
DROP PROCEDURE IF EXISTS hourlink_apply_showcase_tx;
