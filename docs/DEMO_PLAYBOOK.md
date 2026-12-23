# Kịch bản Demo 5 phút — HourLink (Capstone Defense Playbook)

> Tài liệu giúp chạy trọn vẹn buổi thuyết trình 5 phút mượt mà trên dữ liệu thật (**0 dữ liệu giả**, **0 ví lệch sổ cái**). Toàn bộ bộ seed là **idempotent** — chạy lại bao nhiêu lần vẫn sạch đẹp như cũ.

---

## 1. Tài khoản Demo sẵn sàng

Mật khẩu chung cho các tài khoản demo (`demo.*` và `org.*`): **`Demo@123`**

| Vai trò | Email | Mục đích chính khi demo |
|---|---|---|
| **Cá nhân chính (Mentor & Học viên)** | `demo.khoa@hourlink.vn` | **Streak 4 tuần**, đủ điều kiện bấm nhận **Nhiệm vụ tuần (+0.5 TC)** trực tiếp, có **2 buổi `UPCOMING`** (1 Online Jitsi + 1 Offline), **chuỗi Follow-up 2 buổi**, **4 bài đã chấm** (điểm tăng `7.5 → 8.5 → 9.4`), **1 bài chờ chấm** (`AI Co-pilot`), **2 bài sắp đến hạn**. |
| **Cá nhân phụ (Mentor & Học viên)** | `demo.baongoc@hourlink.vn` | Học viên/Mentor đối ứng trong chuỗi Follow-up và đã nhận 1 nhiệm vụ tuần. |
| **Tổ chức Cộng đồng** | `org.techclub@hourlink.vn` / `org.xanh@hourlink.vn` | Quản lý hoạt động tình nguyện cộng đồng & duyệt giờ TC thưởng (`BONUS`). |
| **Quản trị viên (`ROLE_ADMIN`)** | `admin@hourlink.vn` | Đăng nhập `ADMIN/` Web *(dùng mật khẩu admin local hiện có của bạn)* — xem Dashboard, lọc `DISPUTED` phân xử tranh chấp escrow, đối soát Ví, Audit Logs, xuất CSV. |

---

## 2. Checklist 30 giây trước khi lên bảo vệ

1. **Bật Docker MySQL & AI service** (từ thư mục gốc dự án):
   ```powershell
   docker compose -f BE/docker-compose.yml up -d mysql_db ai
   ```
2. **Nạp dữ liệu full bằng 1 lệnh** (chạy lặp lại thoải mái, tự kiểm tra đối soát ví = `0` lệch):
   ```powershell
   .\scripts\seed-demo.ps1
   ```
3. **Kiểm tra nhanh Backend & AI đều xanh**:
   ```powershell
   Invoke-RestMethod http://localhost:8085/api/actuator/health
   Invoke-RestMethod http://localhost:8000/health
   ```
4. **Mở sẵn 2 cửa sổ cạnh nhau**:
   - **Mobile / Expo Web (`FE/`)** đã đăng nhập `demo.khoa@hourlink.vn`.
   - **ADMIN Web (`ADMIN/`)** đã đăng nhập `admin@hourlink.vn` (mở sẵn trang **Lịch hẹn** lọc `DISPUTED`).

---

## 3. Kịch bản Demo 5 phút (từng mốc)

### Phút 0:00 – 1:00 | Khám phá, Bộ lọc nâng cao & Bản đồ Mentor (S6)
1. Mở tab **Khám phá** → bấm nút **Bộ lọc nâng cao** cạnh ô tìm kiếm (hiện badge số bộ lọc đang bật).
2. Chọn **Rảnh theo Thứ** (`T3` hoặc `T7`) + sắp xếp **Uy tín cao nhất** → bấm **Áp dụng** (tự động cuộn thẳng xuống danh sách thật, đã trừ các khung giờ đã có lịch hẹn).
3. Bấm chuyển sang chế độ **Bản đồ**:
   - Khoe các **ghim Avatar Mentor HourLink** (mỗi ghim = 1 mentor, viền màu theo danh mục, nhãn `★ điểm`, chấm xanh lịch rảnh tuần).
   - Chỉ thanh **HUD Time Bank** (`X Mentor · Y Kỹ năng · 1 TC/giờ`) và ghi chú **vùng mờ ~1km bảo vệ quyền riêng tư**.
   - Bấm 1 ghim bất kỳ → chọn môn học & thấy 2 nút **Xem hồ sơ** / **Mời học (1 TC)**.

### Phút 1:00 – 2:00 | Trợ lý AI Bong bóng nổi đọc DB thật (S2) & AI Matching (S6)
1. Kéo **bong bóng chat AI nổi** (kiểu Messenger) ở góc màn hình → mở cửa sổ trò chuyện nổi độc lập.
2. Bấm 1 câu hỏi nhanh (*"Số dư Time Credit hiện tại của tôi?"* hoặc *"Lịch học và bài tập sắp tới của tôi?"*):
   - AI trả lời streaming **dữ liệu thật** từ MySQL (số dư `balance` + `held_amount`, 2 buổi sắp tới, 2 bài tập sắp đến hạn) kèm **Action Cards** bấm mở thẳng màn đích.
3. Mở **Hồ sơ → Yêu cầu hỗ trợ → AI gợi ý**:
   - Cho hội đồng thấy AI Python (`paraphrase-multilingual-MiniLM-L12-v2`) chấm điểm **60% Kỹ năng + 20% Lịch rảnh thật + 20% Uy tín** kèm chip **Khung giờ trùng khớp**.

### Phút 2:00 – 3:00 | Phòng học Online, Bài tập AI Co-pilot & Learning Analytics
1. Mở tab **Lịch hẹn**:
   - Mở buổi **`Review wireframe Dashboard bằng Figma`** (`UPCOMING` Online) → khoe nút **Phòng học Jitsi 1 chạm** & **Thêm vào Lịch (`.ics` / Google Calendar)**.
   - Mở buổi **`Spring Boot (Buổi 2)`** (`COMPLETED`) → khoe **Đặt tiếp buổi học 1 chạm (Follow-up)**.
2. Mở mục **Bài tập → Chờ chấm**:
   - Mở bài **`Hoàn thiện Exception Handler & JUnit Test`** của `demo.baongoc` → bấm **AI gợi ý chấm điểm (AI Co-pilot)** điền sẵn điểm & nhận xét góp ý.
3. Mở **Thống kê Tiến bộ Học tập (Learning Analytics)**:
   - Khoe biểu đồ chuỗi điểm tăng dần (`7.5 → 8.5 → 9.4`) và tỷ lệ hoàn thành thật từ DB.

### Phút 3:00 – 4:00 | Streaks 4 tuần, Nhiệm vụ Tuần, Bảng Vinh danh (S5) & Cộng đồng
1. Về tab **Trang chủ**:
   - Khoe thẻ **Chuỗi 4 tuần liên tiếp (Streak)** và **Nhiệm vụ tuần**.
   - Bấm **Nhận +0.5 TC** ở nhiệm vụ **Hoàn thành 1 buổi học** → cộng ngay vào ví (`BONUS` kèm `idempotency_key`, không lệch sổ cái).
   - Bấm mở **Bảng Vinh danh** (Top Mentor / Học viên / Tình nguyện viên).
2. Chuyển tab **Cộng đồng** → xem 8 hoạt động do 4 tài khoản Tổ chức thật tạo.

### Phút 4:00 – 5:00 | ADMIN Web Ops Suite & Phân xử Tranh chấp Escrow (A2)
1. Chuyển sang cửa sổ **ADMIN Web**, bật thử nút **Dark Mode**.
2. Trang **Lịch hẹn → lọc `DISPUTED`** (có sẵn 2 tranh chấp `OPEN` khớp tiền tạm giữ `held_amount`):
   - Mở tranh chấp **`Lập kế hoạch Digital Marketing 30 ngày`** (`1.5 TC`).
   - Bấm **Phân xử tranh chấp** → chọn **`SPLIT_ESCROW` (0.75 TC hoàn học viên / 0.75 TC trả mentor)** → Xác nhận.
3. Chuyển sang trang **Ví Time Credit** → khoe **Đối soát bất biến = `0` ví lệch**.
4. Mở **Audit Logs** (vừa tự ghi nhận thao tác phân xử) & bấm **Xuất CSV UTF-8 BOM**.

---

## 4. Xử lý dự phòng khi gặp sự cố

| Tình huống | Cách xử lý ngay |
|---|---|
| **Mất mạng / Wi-Fi phòng thi yếu** | App tự đọc dữ liệu cache **Offline-First SQLite** (yêu cầu, lịch hẹn, bài tập, lịch sử ví) không bị màn hình trắng. |
| **Chưa có / hết hạn `GEMINI_API_KEY`** | **AI Concierge** và **AI Co-pilot** tự chuyển sang chế độ **Context-Aware Fallback** — vẫn đọc đúng dữ liệu thật từ MySQL & trả Action Cards. |
| **Cần reset lại trạng thái trước lượt demo mới** | Chạy lại `.\scripts\seed-demo.ps1` (hoàn toàn idempotent, không nhân đôi dữ liệu, luôn giữ `0` ví lệch). |
| **Muốn kiểm tra `hourlink_ai` đã nạp code S6 mới chưa** | Chạy `docker compose -f BE/docker-compose.yml up -d --build ai`. |
