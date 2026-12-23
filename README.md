# 🕐 HourLink — Nền tảng Trao đổi Kỹ năng Thời gian (Time Credit Exchange)

> **Đồ án Tốt nghiệp Đại học (Capstone Project)**  
> Hệ sinh thái kết nối người cần học kỹ năng và người chia sẻ tri thức theo mô hình **Ngân hàng Thời gian (Time Banking)**: **1 giờ hỗ trợ = 1.0 Time Credit**, không dùng tiền mặt — gồm **App Mobile & Web (Expo SDK 58)**, **Cổng Quản trị Ops Suite (React 19 + Vite 6)**, **Backend REST/SSE (Java 21 + Spring Boot 3.2.5)** và **AI Microservice (Python FastAPI)**.

![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot 3.2.5](https://img.shields.io/badge/Spring_Boot-3.2.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK_58-000020?style=flat-square&logo=expo&logoColor=white)
![React 19](https://img.shields.io/badge/Admin_Web-React_19_+_Vite_6-61DAFB?style=flat-square&logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/AI_Service-FastAPI_+_MiniLM-009688?style=flat-square&logo=fastapi&logoColor=white)
![MySQL 8.0](https://img.shields.io/badge/MySQL-8.0.40_+_Flyway_V1..V7-4479A1?style=flat-square&logo=mysql&logoColor=white)
![CI 5 Jobs](https://img.shields.io/badge/GitHub_Actions-5_CI_Jobs_+_Fastlane_APK-2088FF?style=flat-square&logo=githubactions&logoColor=white)

### 📊 Quy mô dự án thực tế
| Chỉ số | Giá trị thực tế trong source code |
|---|---|
| **Thành phần ứng dụng** | **4** (`FE/` Mobile & Web · `ADMIN/` Web Portal · `BE/` REST/SSE API · `AI/` ML Microservice) |
| **Module Backend & Màn hình** | **21** domain packages (`BE/`) · **60** route Expo Router (`FE/app/`) · **12** trang quản trị (`ADMIN/`) |
| **Cơ sở dữ liệu** | **43** bảng MySQL 8.0 / **43** JPA Entities · **7** Flyway migrations (`V1` → `V7`) · Hibernate `validate` |
| **API & Realtime** | **198+** Backend REST/SSE endpoints + **3** AI endpoints · **30/30** `NotificationType` SSE realtime |
| **Offline-First & Local AI** | **11** bảng SQLite cục bộ (`hourlink.db` / `localStorage` Web) · **3** tầng AI (On-Device + Local ML + Cloud Gemini) |
| **Kiểm thử tự động** | **280** JUnit 5 tests (`BE`) · **24** suites / **142** Jest tests (`FE`) · Python `unittest` (`AI`) · `oxlint` + `vite build` (`ADMIN`) |

---

## 📋 Mục lục

- [1. Giới thiệu & Vai trò người dùng](#-1-giới-thiệu--vai-trò-người-dùng)
- [2. Kiến trúc hệ thống](#-2-kiến-trúc-hệ-thống)
- [3. Toàn bộ Tính năng đã triển khai](#-3-toàn-bộ-tính-năng-đã-triển-khai)
- [4. Cơ chế Offline-First & Phân tách Online/Offline](#-4-cơ-chế-offline-first--phân-tách-onlineoffline)
- [5. Hệ sinh thái AI 3 tầng](#-5-hệ-sinh-thái-ai-3-tầng)
- [6. Công nghệ sử dụng](#-6-công-nghệ-sử-dụng)
- [7. Tóm tắt API Endpoints chính](#-7-tóm-tắt-api-endpoints-chính)
- [8. Database Migration (Flyway)](#-8-database-migration-flyway)
- [9. Yêu cầu hệ thống & Hướng dẫn Cài đặt](#-9-yêu-cầu-hệ-thống--hướng-dẫn-cài-đặt)
- [10. Dữ liệu & Tài khoản Demo nhanh](#-10-dữ-liệu--tài-khoản-demo-nhanh)
- [11. Cấu trúc thư mục dự án](#-11-cấu-trúc-thư-mục-dự-án)
- [12. Kiểm thử Tự động & CI/CD Pipeline](#-12-kiểm-thử-tự-động--cicd-pipeline)
- [13. Xử lý Lỗi thường gặp (Troubleshooting)](#-13-xử-lý-lỗi-thường-gặp-troubleshooting)
- [14. Tài liệu tham khảo & License](#-14-tài-liệu-tham-khảo--license)

---

## 🎯 1. Giới thiệu & Vai trò người dùng

**HourLink** xây dựng cộng đồng học tập ngang hàng công bằng nơi mọi người đều có thể dạy thứ mình giỏi để tích lũy **Time Credit (TC)** và dùng TC đó học kỹ năng mới:
- Mọi thành viên mới nhận ngay **5.0 TC** khởi đầu để trải nghiệm.
- Mọi buổi học được bảo vệ bằng **Time Credit Escrow** (tạm giữ khi xác nhận lịch, chỉ giải phóng khi hoàn tất xác thực 2 chiều QR/OTP hoặc qua phân xử tranh chấp của Quản trị viên).
- Trải nghiệm đa nền tảng **iOS / Android / Web**, hỗ trợ **Dark/Light Mode Material 3**, **Offline-First SQLite** và **AI 3 tầng**.

### Phân quyền 3 vai trò (RBAC)

| Vai trò | Role trong hệ thống | Giao diện sử dụng | Quyền hạn & Nghiệp vụ chính |
|---|---|---|---|
| **Cá nhân** *(Mentor & Học viên)* | `ROLE_USER` (`userType = individual`) | `FE/` (iOS, Android, Web) | Đăng kỹ năng & minh chứng, đăng yêu cầu hỗ trợ, dùng AI Matching & Bản đồ Mentor, gửi/nhận lời mời, khai báo lịch rảnh tuần, đặt lịch/phòng Jitsi/xuất `.ics`/Follow-up, xác thực QR/OTP, chat 1-1 realtime, giao/nộp/chấm bài tập & AI Co-pilot, xem Learning Analytics, tham gia hoạt động cộng đồng, giữ Streak & nhận thưởng Quest, hỏi Trợ lý AI nổi. |
| **Tổ chức / CLB** | `ROLE_ORGANIZATION` (`userType = organization`) | `FE/` (`OrganizationHomeScreen`) | Tạo và quản lý hoạt động tình nguyện/cộng đồng, xem danh sách thành viên đăng ký, chat nhóm hoạt động, kiểm duyệt ảnh minh chứng (kèm điểm chất lượng từ On-Device AI) và duyệt cộng `BONUS` Time Credit cho tình nguyện viên. |
| **Quản trị viên** | `ROLE_ADMIN` (`userType = admin`) | `ADMIN/` (Web Ops Suite) | Toàn quyền vận hành trên 12 trang quản trị: Dashboard KPI, quản lý & khóa/mở tài khoản, kiểm duyệt kỹ năng/bài tập/cộng đồng, xử lý báo cáo vi phạm, **phân xử tranh chấp `DISPUTED` & giải phóng Escrow**, **đối soát sổ cái Ví**, điều chỉnh TC có lý do, xem **Audit Logs + xuất CSV**, phát **Thông báo Toàn hệ thống (SSE + Expo Push)**. |

---

## 🏗️ 2. Kiến trúc hệ thống

```mermaid
flowchart TB
    subgraph Clients["Tầng Giao diện (Clients)"]
        FE["FE Mobile & Web\nExpo SDK 58 · RN 0.88 · TypeScript\nClean Architecture 3 lớp\nSQLite 11 bảng · On-Device AI"]
        ADMIN["ADMIN Web Ops Suite\nReact 19 · Vite 6 · TS 5.9\n12 trang quản trị · Tailwind 4\nRecharts · TanStack Table"]
    end

    subgraph Core["Tầng Dịch vụ Lõi (Docker Stack)"]
        BE["Spring Boot 3.2.5 Backend (:8085/api)\nJava 21 · 21 Domain Packages\nJWT + Refresh Rotation · Rate Limit\nFlyway V1..V7 · Actuator · SSE"]
        AI["FastAPI AI Service (:8000)\nPython 3.11 · hourlink_ai\nTF-IDF + MiniLM-L12-v2\nSchedule Overlap Scoring"]
        DB[("MySQL 8.0.40 (:3308)\nhourlink_db · 43 bảng\n+ phpMyAdmin (:8081)")]
    end

    subgraph External["Dịch vụ Bên ngoài (Cloud / BaaS)"]
        GEMINI["Google Gemini API\n(gemini-3.5-flash-lite)\nSSE Chat & Co-pilot"]
        FB["Firebase\nSocial Auth + Firestore Chat"]
        CDN["Cloudinary CDN\nMedia & Attachments (≤ 50MB)"]
        PUSH["Expo Push + Gmail SMTP\nPush Notification & OTP Email"]
        JITSI["Jitsi Meet\nPhòng học Online 1-chạm"]
    end

    FE -- "REST + SSE (JWT)" --> BE
    ADMIN -- "REST (JWT ROLE_ADMIN)" --> BE
    FE -. "Chat Realtime & Social Auth" .-> FB
    FE -. "Video Call" .-> JITSI
    BE --> DB
    BE --> AI
    BE --> GEMINI
    BE --> FB
    BE --> CDN
    BE --> PUSH
```

---

## ✨ 3. Toàn bộ Tính năng đã triển khai

### 3.1. Xác thực, Bảo mật & Hồ sơ Cá nhân
- Đăng ký / Đăng nhập bằng Email & mật khẩu (BCrypt) hoặc **Google / Apple ID qua Firebase Auth (BaaS)** (`POST /api/auth/social-login`).
- Xác thực tài khoản qua email và **Quên mật khẩu qua OTP Email** (6 số có thời hạn), tự động **thu hồi toàn bộ JWT cũ** sau khi đổi mật khẩu (`password_changed_at`).
- **Refresh Token Rotation** tự động (kèm hàng đợi tránh gọi refresh trùng) ở cả `FE/` và `ADMIN/`.
- **Rate Limiting** theo cửa sổ trượt (`RateLimitingFilter`): giới hạn `/auth/*` (20 req/60s theo IP) và các endpoint AI (15 req/60s theo User/IP).
- **ErrorBoundary toàn cục** (`AppErrorBoundary`, `AdminErrorBoundary`) và cầu nối hộp thoại đồng nhất trên Mobile & Web (`AppAlertModal` + `installWebAlertBridge`).

### 3.2. Quản lý Kỹ năng, Minh chứng & Khám phá Bản đồ Khu vực
- Đăng, chỉnh sửa, bật/ẩn kỹ năng chia sẻ; đính kèm **minh chứng chuyên môn** (ảnh chứng chỉ, PDF đề cương) qua Cloudinary CDN — chạy trước **On-Device AI** chấm điểm chất lượng & phân loại ảnh.
- **Khám phá Mentor & Bộ lọc nâng cao:** tìm kiếm từ khóa, lọc theo 8 danh mục, hình thức (`ONLINE` / `OFFLINE` / `BOTH`), **rảnh theo Thứ (`T2..CN`)**, khu vực tỉnh/thành và sắp xếp theo uy tín/kinh nghiệm.
- **Bản đồ Khu vực (`ExploreRegionMap`):** hiển thị ghim Avatar Mentor (viền màu theo danh mục, nhãn `★ điểm`, chấm xanh lịch rảnh tuần) trên nền OpenStreetMap/Leaflet không cần API key, **làm mờ vị trí ~1km** để bảo vệ quyền riêng tư, xem hồ sơ & gửi lời mời học ngay từ ghim bản đồ.

### 3.3. Lời mời Hỗ trợ 2 chiều & Vòng đời Lịch hẹn (8 trạng thái)
- **Lời mời 2 chiều (`invitation/`):** gửi lời mời từ Khám phá / AI gợi ý; người nhận chấp nhận, từ chối kèm lý do, hoặc đề xuất thời gian khác → chuyển trực tiếp sang tạo lịch hẹn.
- **Lịch rảnh theo tuần (`user_availability_slot`) & Chống trùng lịch (`Double-Booking Guard`):** khai báo khung giờ rảnh `T2–CN` (có mẫu nhanh), kiểm tra chồng chéo và tự động khóa xung đột giờ 2 phía khi đặt lịch.
- **Vòng đời đầy đủ:** `PENDING` → `CONFIRMED` → `UPCOMING` → `IN_PROGRESS` → `COMPLETED` / `CANCELLED` / `RESCHEDULED` / `DISPUTED` (tự động chuyển trạng thái qua Scheduler).
- **Phòng học Online 1-chạm (Jitsi Meet):** tự sinh link phòng học miễn phí, vào phòng hoặc sao chép link ngay trên chi tiết lịch hẹn.
- **Xuất Lịch biểu (`.ics` / Google Calendar):** thêm buổi học vào Google Calendar hoặc tải file `.ics` (Apple Calendar / Outlook).
- **Đặt tiếp buổi học 1-chạm (Follow-up Booking):** tạo nhanh buổi tiếp nối từ buổi `COMPLETED`, hiển thị lộ trình chuỗi buổi học (*Buổi 1 → Buổi 2 → ...*).
- **Xác thực buổi học 2 chiều (QR Code / OTP):** người hỗ trợ tạo mã QR/OTP → người học quét QR hoặc nhập OTP để bắt đầu buổi học thực tế.

### 3.4. Ví Time Credit Escrow & Phân xử Tranh chấp (`DISPUTED`)
- **Escrow nguyên tử (Pessimistic Lock):** giữ (`HOLD`) TC khi xác nhận lịch; tự động chuyển (`SPEND` / `EARN`) khi hoàn thành hoặc hoàn (`RELEASE`) khi hủy hợp lệ.
- **Lịch sử giao dịch chi tiết** phân loại `INITIAL`, `HOLD`, `RELEASE`, `SPEND`, `EARN`, `BONUS`, `ADJUSTMENT`, `DISPUTE_*`.
- **Phân xử Tranh chấp (`DISPUTED`):** mở tranh chấp kèm lý do khi có sự cố/vắng mặt → Admin xem xét và chốt 1 trong 3 phương án nguyên tử:
  - `REFUND_FULL` (hoàn 100% TC tạm giữ cho học viên)
  - `RELEASE_TO_PROVIDER` (giải phóng 100% TC cho người hỗ trợ)
  - `SPLIT_ESCROW` (chia đôi Escrow theo tỷ lệ thỏa đáng)

### 3.5. Hệ thống Bài tập, Barem chấm điểm, AI Co-pilot & Learning Analytics
- **Giao & Quản lý bài tập:** 3 loại (`PREPARATION`, `PRACTICE`, `ASSESSMENT`), 2 chế độ chấm (`TOTAL_SCORE` / `CRITERIA_SUM` kèm **8 bộ mẫu barem**), gia hạn deadline, cấp thêm lượt nộp (`attemptNo`).
- **Nộp bài đa phương tiện:** văn bản, liên kết và tệp đính kèm **PDF, DOC/DOCX, PPT/PPTX, ZIP, Ảnh (≤ 10MB), Audio/Video (≤ 50MB)**; xem trước PDF/Office/Ảnh/Audio/Video trực tiếp in-app (`AttachmentPreviewModal`).
- **AI Co-pilot (`AssignmentAiCopilotService`):** tự soạn đề & barem từ ngữ cảnh buổi học, gợi ý điểm số từng tiêu chí + nhận xét nháp (có fallback `hourlink-rule-copilot` khi Gemini `503`/mất mạng). Cho phép Mentor sửa điểm trong vòng 24 giờ.
- **Biểu đồ Tiến bộ học tập (`LearningAnalyticsScreen`):** theo dõi chuỗi điểm, tỷ lệ đạt/hoàn thành và thời gian phản hồi cho cả vai trò Học viên & Mentor.
- **Nhắc hạn tự động:** Scheduler quét bài tập sắp đến hạn, gửi thông báo đẩy & nhắc cục bộ trên thiết bị.

### 3.6. Chat 1-1 Realtime Hybrid (MySQL + Firebase Firestore)
- Lưu trữ bền vững trên MySQL đồng bộ realtime tức thì qua Firebase Firestore (fallback REST tự động nếu không cấu hình Firebase).
- Hỗ trợ gửi ảnh/tài liệu PDF, đề xuất đổi lịch hẹn ngay trong khung chat, **thu hồi tin nhắn (≤ 10 phút)**, **xóa phía tôi**, xem hồ sơ đối phương, **chặn & báo cáo tin nhắn**, hiển thị badge tin nhắn chưa đọc realtime.

### 3.7. Hoạt động Cộng đồng & Bảng điều khiển Tổ chức
- **Tổ chức / CLB (`OrganizationHomeScreen`):** tạo & quản lý hoạt động cộng đồng, chat nhóm với người tham gia, duyệt ảnh minh chứng (có điểm On-Device AI) và duyệt cộng `BONUS` TC.
- **Cá nhân (`CommunityHomeScreen`):** theo dõi tổ chức, đăng ký/hủy tham gia, nộp ảnh minh chứng hoạt động (tự động phân tích độ nét/nhãn ảnh ngay trên máy).

### 3.8. Gamification, Đánh giá 4 tiêu chí & Huy hiệu Tiến hóa
- **Chuỗi thói quen (Streaks):** ghi nhận số tuần hoạt động liên tiếp và kỷ lục cá nhân.
- **Nhiệm vụ Tuần (Quests):** 3 nhiệm vụ hàng tuần (*Hoàn thành 1 buổi học*, *Nộp đúng hạn 1 bài tập*, *Tham gia 1 hoạt động cộng đồng*), nhận thưởng **+0.5 TC/nhiệm vụ** với khóa chống nhận trùng `idempotency_key`.
- **Bảng Vinh danh Cộng đồng (`LeaderboardScreen`):** xếp hạng Top Mentor, Học viên & Tình nguyện viên theo Tuần / Tháng / Tất cả.
- **Đánh giá 4 tiêu chí & Huy hiệu:** chấm *Đúng giờ, Thái độ, Giao tiếp, Chất lượng*, cập nhật điểm uy tín trung bình, gửi thông báo realtime `NEW_RATING` và tự mở khóa Huy hiệu tiến hóa theo cấp bậc.

### 3.9. Thông báo Thời gian thực (In-App SSE + Push)
- Luồng **Server-Sent Events (`GET /api/notification/stream`)** phủ đủ **30/30 `NotificationType`** (bao gồm cả Thông báo Toàn hệ thống từ Admin & Đánh giá mới).
- **Banner nổi Heads-up (`NotificationToast`):** hiển thị nổi mượt mà như app di động thực thụ trên cả Web (Portal) và Mobile (SafeArea), có hàng đợi FIFO, thanh đếm ngược, tự đánh dấu đã đọc khi bấm và điều hướng đúng màn hình đích (`notificationNav.ts`).
- Kết hợp **Expo Push Notifications** gửi thông báo đẩy tới thiết bị di động.

### 3.10. Trust & Safety (Báo cáo Vi phạm & Chặn người dùng)
- Báo cáo Người dùng, Tin nhắn, Lịch hẹn hoặc Kỹ năng kèm mô tả & bằng chứng ảnh; theo dõi trạng thái xử lý tại *Báo cáo của tôi*.
- Chặn/bỏ chặn người dùng 2 chiều (ẩn tương tác chat/lời mời).

### 3.11. Cổng Quản trị Ops Suite (`ADMIN/` — 12 trang)
| # | Trang quản trị | Chức năng chính |
|---|---|---|
| 1 | **Dashboard** | KPI tổng quan hệ thống, biểu đồ tăng trưởng người dùng/lịch hẹn/Time Credit (Recharts) |
| 2 | **Người dùng (`Users`)** | Tìm kiếm, lọc vai trò/trạng thái/khu vực, phân trang chuẩn, khóa/mở khóa tài khoản |
| 3 | **Chi tiết Người dùng (`UserDetail`)** | Xem hồ sơ đầy đủ, ví TC, lịch sử lịch hẹn, kỹ năng, báo cáo liên quan |
| 4 | **Kỹ năng (`Skills`)** | Kiểm duyệt kỹ năng chia sẻ, quản lý danh mục kỹ năng |
| 5 | **Lịch hẹn & Tranh chấp (`Appointments`)** | Lọc theo trạng thái (đặc biệt `DISPUTED`), **phân xử tranh chấp & giải phóng Escrow** |
| 6 | **Ví Time Credit (`Wallet`)** | Xem giao dịch toàn hệ thống, điều chỉnh TC có ghi chú bắt buộc, **Đối soát sổ cái Ví (Reconciliation = 0 lệch)** |
| 7 | **Bài tập (`Assignments`)** | Giám sát danh sách bài tập, trạng thái nộp & chấm điểm |
| 8 | **Cộng đồng (`Community`)** | Kiểm duyệt và quản lý hoạt động cộng đồng của các Tổ chức/CLB |
| 9 | **Báo cáo Vi phạm (`Reports`)** | Xem bằng chứng vi phạm, cập nhật trạng thái xử lý & phản hồi |
| 10 | **Nhật ký kiểm toán (`AuditLogs`)** | Truy vết mọi hành động quản trị (ai làm gì, khi nào, trước/sau) + **Xuất CSV UTF-8 BOM** |
| 11 | **Thông báo Toàn hệ thống (`Broadcasts`)** | Phát thông báo theo nhóm đối tượng (Tất cả / Cá nhân / Tổ chức) đẩy tức thì qua **SSE + Expo Push** |
| 12 | **Đăng nhập Admin (`Login`)** | Xác thực riêng cho `ROLE_ADMIN` kèm hỗ trợ Dark/Light Mode |

### 3.12. Thực hành Kỹ năng mềm & Chứng nhận số (`HL-CERT-YYYY-XXXXXX`)
- Backend (`practice/` module) và màn hình [`CertificatesScreen.tsx`](./FE/src/screens/profile/CertificatesScreen.tsx) cho phép xem chứng nhận đã đạt / đã cấp và tra cứu xác thực công khai theo mã `HL-CERT-...`.
- *Ghi chú minh bạch:* Card giao bài thực hành cũ (`SoftSkillPracticeCard.tsx`) hiện tạm tách khỏi màn Chi tiết lịch hẹn sau khi tích hợp hệ thống Bài tập & Barem nâng cao.

---

## 📱 4. Cơ chế Offline-First & Phân tách Online/Offline

Ứng dụng Mobile dùng **SQLite thật (`hourlink.db`, WAL mode)** gồm **11 bảng** tại [`FE/src/offline/database.ts`](./FE/src/offline/database.ts) và tự động dùng bản tương thích `localStorage` tại [`FE/src/offline/database.web.ts`](./FE/src/offline/database.web.ts) trên Web (tự xóa sạch toàn bộ cache khi Đăng xuất).

| Nhóm chức năng | Trạng thái khi mất mạng | Chi tiết kỹ thuật |
|---|---|---|
| **Xem dữ liệu đã lưu (Read Offline)** | ✅ **Dùng được** | Trang chủ (lọc đúng 1 lịch sắp tới gần nhất bằng `selectUpcomingAppointmentsForHome`, không lẫn lịch sử cũ), Lịch hẹn (3 tab + badge), Bài tập & chi tiết đề/barem/điểm, Ví TC & 50 giao dịch gần nhất, Thông báo, Khám phá Mentor (`cached_skills` + lọc không dấu/hình thức/khu vực/thứ rảnh), Yêu cầu hỗ trợ & Chi tiết, Kết quả AI gợi ý (`cached_ai_recommendations`). |
| **On-Device Local AI (0ms mạng)** | ✅ **Dùng được** | **Trợ lý AI nổi & toàn trang (`offlineAiConcierge.ts`)** đọc trực tiếp dữ liệu thật từ SQLite (Ví, Lịch, Bài tập, Mentor) + Action Cards; **AI phân loại kỹ năng** khi đăng bài (`post.tsx`); **AI gợi ý người hỗ trợ cục bộ** (`AiSuggestScreen.tsx`); **Chấm chất lượng & gắn nhãn ảnh minh chứng** (`onDeviceAi.ts`). |
| **Thao tác ghi hàng đợi (Write Queue → Auto-Sync)** | ✅ **Dùng được** | **Đăng yêu cầu hỗ trợ** (`CREATE_HELP_REQUEST`), **Gửi lời mời hỗ trợ** (`SEND_INVITATION`) và **Đánh giá buổi học** (`RATING`) được lưu vào `offline_sync_queue`, hiển thị trên `OfflineBanner` và tự đồng bộ khi có mạng lại qua `SyncManager` + `queuePolicy.ts`. |
| **Nghiệp vụ nhạy cảm & Realtime** | 🌐 **Bắt buộc Online** | Giao dịch **Time Credit Escrow** (đặt/xác nhận/hủy/đổi lịch, tranh chấp), **Check-in QR/OTP**, **Chat 1-1 Firestore**, **Jitsi Meet**, **Upload file Cloudinary**, **Đăng nhập/OTP** — bắt buộc kết nối server để khóa dòng DB (ACID), chống chi tiêu lặp (double-spending) và trùng lịch thật. |

---

## 🤖 5. Hệ sinh thái AI 3 tầng

| Tầng AI | Công nghệ & Vị trí | Chức năng chính | Cơ chế chống lỗi |
|---|---|---|---|
| **Tầng 1 — Local ML Microservice** | Python FastAPI (`AI/`, container `hourlink_ai` port `8000`) | • **Hybrid Classifier** (40% TF-IDF Word/Char + LR, 60% `paraphrase-multilingual-MiniLM-L12-v2` + LR) đạt **81.76%** (5-Fold trên 6.471 mẫu, vượt 69.77% TF-IDF và 78.11% Semantic thuần).<br>• **AI Matching MCDM:** $\text{Match\%} = 60\%\times\text{Cosine} + 20\%\times\text{Trùng lịch thật} + 20\%\times\frac{\text{Rating}}{5}$ + giải thích XAI. | Chạy cục bộ trong Docker, lưu cache weight HuggingFace trên volume `ai_hf_cache`, không phụ thuộc API trả phí. |
| **Tầng 2 — Cloud LLM (Gemini)** | Google Gemini (`gemini-3.5-flash-lite`), gọi từ `BE/` | • **Trợ lý AI Cá nhân hóa nổi (Messenger-style)** (`POST /api/ai-chat/stream`): SSE streaming đọc dữ liệu thật từ MySQL + Action Cards.<br>• **AI Co-pilot Bài tập:** sinh đề/barem và gợi ý chấm điểm theo từng tiêu chí. | Khi `GEMINI_API_KEY` trống, quá tải `503` hoặc rớt mạng → tự fallback sang `ContextAwareFallback` (BE) / `hourlink-rule-copilot` (BE) / `offlineAiConcierge` (FE). |
| **Tầng 3 — On-Device Local AI** | Thuần TypeScript chạy ngay trên CPU thiết bị (`FE/src/ai/`) | • `onDeviceAi.ts`: phân tích ảnh minh chứng (độ nét `15–99`, cảnh báo ảnh mờ, phân loại Chứng chỉ/Hoạt động/Screenshot, hỗ trợ ML Kit OCR), phân loại kỹ năng offline, lọc Khám phá & xếp hạng Mentor cục bộ (`recommendHelpersOnDevice`).<br>• `offlineAiConcierge.ts`: Trợ lý AI offline đọc SQLite + Action Cards. | Hoạt động **100% offline**, độ trễ `~1–20ms`, không tốn băng thông mạng. |

---

## 🛠️ 6. Công nghệ sử dụng

### Frontend Mobile & Web (`FE/`)
| Công nghệ | Phiên bản | Vai trò |
|---|---|---|
| React Native + Expo | SDK 58 (`0.88.1`) | Ứng dụng đa nền tảng iOS / Android / Web |
| Expo Router | `~58.0.31` | Điều hướng file-based (60 màn hình) |
| TypeScript | `~6.0.3` | Kiểm tra kiểu tĩnh nghiêm ngặt (`strict: true`) |
| Zustand + TanStack Query | `^4.5`, `^5.0` | Quản lý trạng thái toàn cục & server state |
| Axios + `expo/fetch` | `^1.7` | REST client (auto refresh token) & SSE streaming |
| `expo-sqlite` + NetInfo | `~58.0.17`, `12.0.1` | Cơ sở dữ liệu Offline-First (11 bảng) & giám sát mạng |
| Firebase SDK | `^12.16.0` | Social Auth (Google/Apple) & Chat Realtime Firestore |
| React Native Paper / Reanimated 4 | `^5.15`, `4.7.1` | Giao diện Material 3, Dark/Light Mode & chuyển động 60fps |
| `expo-camera` / `expo-notifications` | `~58.0`, `~58.1` | Quét QR check-in & thông báo cục bộ/đẩy |

### Admin Web Portal (`ADMIN/`)
| Công nghệ | Phiên bản | Vai trò |
|---|---|---|
| React + Vite | `19.2.8`, `6.4.3` | SPA quản trị Ops Suite (code-splitting 12 trang) |
| TypeScript + oxlint | `~5.9.2`, `^0.16.12` | Type safety & static linter tốc độ cao |
| Tailwind CSS + Lucide Icons | `^4.3`, `^1.30` | Styling hệ thống & Dark/Light Mode |
| TanStack Query / Table + Recharts | `^5.101`, `^8.21`, `^3.10` | Bảng dữ liệu phân trang & biểu đồ thống kê |
| Zustand + Axios + React Hot Toast | `^5.0`, `^1.19`, `^2.6` | Phiên đăng nhập Admin, refresh token & thông báo |

### Backend API (`BE/`)
| Công nghệ | Phiên bản | Vai trò |
|---|---|---|
| Java + Spring Boot | `21`, `3.2.5` | Modular Monolith (21 packages, REST + SSE) |
| Spring Security + Nimbus JOSE JWT | - | RBAC, Refresh Token Rotation, thu hồi token sau đổi mật khẩu |
| Spring Data JPA + Hibernate | `6.4.4` | ORM, `JpaSpecificationExecutor`, `ddl-auto: validate` |
| Flyway | `9.22.3` | Quản lý phiên bản schema MySQL (`V1` → `V7`) |
| MySQL (Docker) | `8.0.40` | Cơ sở dữ liệu chính (43 bảng, `utf8mb4_unicode_ci`) |
| Spring Boot Actuator | - | Healthcheck `/api/actuator/health` & `/api/actuator/info` |
| Firebase Admin / Cloudinary / JavaMail | - | Chat/Push, CDN media (≤ 50MB), gửi OTP Email SMTP |
| Springdoc OpenAPI | - | Tài liệu API tương tác Swagger UI |

### AI Microservice (`AI/`)
| Công nghệ | Phiên bản | Vai trò |
|---|---|---|
| Python + FastAPI | `3.11`, `0.110.0` | Microservice AI độc lập (`hourlink_ai`, port `8000`) |
| Sentence-Transformers | `2.5.1` | Vector ngữ nghĩa đa ngôn ngữ (`MiniLM-L12-v2`) |
| scikit-learn | `1.4.1` | TF-IDF (Word + Char n-gram) + Logistic Regression |
| Pandas / NumPy / Pydantic | - | Huấn luyện tập 6.471 mẫu & validation request/response |

---

## 🔌 7. Tóm tắt API Endpoints chính

Backend cung cấp **198+ endpoints** dưới tiền tố `/api` (xem chi tiết đầy đủ từng request/response tại [`PROJECT_TECHNICAL_DOCUMENTATION.md`](./PROJECT_TECHNICAL_DOCUMENTATION.md) hoặc Swagger UI `http://localhost:8085/api/swagger-ui.html`):

| Nhóm Module | Prefix chính | Endpoint tiêu biểu |
|---|---|---|
| **Xác thực & Mật khẩu** | `/api/auth/**` | `POST /login`, `/register`, `/social-login`, `/refresh`, `/forgot-password`, `/reset-password` |
| **Hồ sơ & Lịch rảnh** | `/api/users/**` | `GET/PUT /me`, `GET/PUT /me/availability`, `GET /{id}/availability`, `/block`, `/blocked` |
| **Kỹ năng & Yêu cầu** | `/api/skill/**`, `/api/help-request/**` | `GET /skill/search` (lọc `availableDayOfWeek`), `POST /skill/{id}/attachments`, `POST /help-request` |
| **AI Matching & AI Chat** | `/api/ai-matching/**`, `/api/ai-chat/**` | `POST /ai-matching/predict-category`, `GET /ai-matching/recommend/{id}`, `POST /ai-chat/stream` (SSE) |
| **Lời mời & Lịch hẹn** | `/api/invitation/**`, `/api/appointment/**` | `POST /invitation`, `POST /appointment`, `/{id}/follow-up`, `/{id}/generate-meeting-room`, `/{id}/verify-code`, `/{id}/confirm-completion` |
| **Ví Time Credit** | `/api/wallet/**` | `GET /wallet`, `GET /wallet/transactions` |
| **Bài tập & AI Co-pilot** | `/api/assignments/**` | `GET /templates`, `POST /ai/generate`, `POST /{id}/submit`, `POST /{id}/submissions/{sid}/ai-suggest-grade`, `GET /my/analytics` |
| **Chat 1-1 & Cộng đồng** | `/api/chat/**`, `/api/community/**` | `POST /chat/conversations/{id}/messages`, `PUT /recall`, `GET /community/feed`, `POST /community/{id}/evidence` |
| **Gamification & Uy tín** | `/api/gamification/**`, `/api/rating/**` | `GET /gamification/summary`, `POST /gamification/quests/{code}/claim`, `GET /gamification/leaderboard`, `POST /rating` |
| **Thông báo & Báo cáo** | `/api/notification/**`, `/api/report/**` | `GET /notification/stream` (SSE realtime), `PUT /{id}/read`, `POST /report` |
| **Quản trị Admin Ops** | `/api/admin/**` | `GET /dashboard`, `POST /appointments/{id}/resolve-dispute`, `GET /wallets/reconciliation`, `GET /audit-logs/export`, `POST /broadcasts` |
| **Giám sát & AI Server** | `/api/actuator/**`, `:8000/**` | `GET /api/actuator/health`, `GET :8000/health`, `POST :8000/api/ai/predict-category`, `POST :8000/api/ai/recommend` |

---

## 🗄️ 8. Database Migration (Flyway)

MySQL `8.0.40` (`hourlink_db`) được kiểm soát phiên bản tự động qua **7 Flyway migrations** (`BE/src/main/resources/db/migration/`), đối chiếu mỗi lần khởi động bằng `spring.jpa.hibernate.ddl-auto=validate`:

| Version | File SQL | Nội dung chính |
|---|---|---|
| `V1` | `V1__baseline_schema.sql` | Khởi tạo schema gốc HourLink (hỗ trợ `baseline-on-migrate=true` cho DB đã có dữ liệu) |
| `V2` | `V2__add_scheduler_and_query_indexes.sql` | Composite index tối ưu scheduler nhắc hạn bài tập, lịch hẹn, thông báo & bảng Admin |
| `V3` | `V3__user_availability_slots.sql` | Bảng `user_availability_slot` lưu khung giờ rảnh theo thứ trong tuần |
| `V4` | `V4__admin_ops_audit_and_broadcast.sql` | Bảng `admin_audit_logs` & `admin_broadcasts` cho Ops Suite |
| `V5` | `V5__user_verification_and_password_security.sql` | Trường xác thực email, OTP quên mật khẩu & `password_changed_at` thu hồi JWT |
| `V6` | `V6__dispute_resolution.sql` | Lưu lý do tranh chấp, quyết định phân xử & giải phóng Escrow |
| `V7` | `V7__streaks_and_weekly_quests.sql` | Bảng chuỗi thói quen (`user_streaks`) & nhiệm vụ tuần (`weekly_quest_claims` có `idempotency_key`) |

```powershell
# Kiểm tra trạng thái & xác thực checksum Flyway
cd BE
.\mvnw.cmd flyway:info flyway:validate `
  "-Dflyway.url=jdbc:mysql://localhost:3308/hourlink_db?useSSL=false&allowPublicKeyRetrieval=true&characterEncoding=UTF-8" `
  "-Dflyway.user=root" "-Dflyway.password=root"
```

---

## 🚀 9. Yêu cầu hệ thống & Hướng dẫn Cài đặt

### Yêu cầu môi trường
| Công nghệ | Phiên bản tối thiểu |
|---|---|
| **Java JDK** | **21** (Temurin / Oracle JDK 21) |
| **Node.js** | **>= 22.13.0** (LTS) |
| **Docker Desktop** | Mới nhất (chạy MySQL 8.0 + phpMyAdmin + AI Service) |
| **Python** *(nếu chạy AI ngoài Docker)* | **>= 3.11** |
| **Expo Go** *(nếu test trên điện thoại)* | **SDK 58** |

### Bước 1 — Clone dự án
```bash
git clone https://github.com/nguyenvanbaoub2005/hourlink.git
cd hourlink
git checkout develop
```

### Bước 2 — Tạo các file biến môi trường `.env`

**1. Backend — `BE/.env`:**
```env
SERVER_PORT=8085
DB_PORT=3308
DB_USERNAME=root
DB_PASSWORD=root
JWT_SIGNER_KEY=hourlink-super-secret-key-time-credit-exchange-platform-2024-very-long-for-hs512-64bytes

# AI Microservice (dùng http://localhost:8000 khi chạy BE local; http://ai:8000 khi chạy BE trong Docker)
AI_SERVICE_URL=http://localhost:8000

# Google Gemini (để trống vẫn chạy bình thường nhờ bộ Fallback nội bộ)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

# Cloudinary (upload ảnh & tệp bài tập)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Gmail SMTP (gửi OTP quên mật khẩu & xác thực email)
MAIL_USERNAME=your_email@gmail.com
MAIL_PASSWORD=your_gmail_app_password
```
> *Tùy chọn Firebase Chat Realtime:* đặt file service account tại `BE/src/main/resources/firebase-service-account.json`. Nếu chưa có, Chat vẫn hoạt động bình thường qua REST API.

**2. Frontend — `FE/.env`:**
```env
# Thay bằng IPv4 LAN máy tính khi test trên điện thoại Expo Go (xem bằng ipconfig / ifconfig)
# Trên Expo Web (localhost), app tự ưu tiên gọi http://localhost:8085/api
EXPO_PUBLIC_API_URL=http://<YOUR_LOCAL_IP>:8085/api
```

**3. Admin Web — `ADMIN/.env` *(tùy chọn, mặc định gọi `http://localhost:8085/api`)*:**
```env
VITE_API_URL=http://localhost:8085/api
```

### Bước 3 — Khởi chạy toàn hệ thống

**1. Bật MySQL, phpMyAdmin & AI Microservice bằng 1 lệnh Docker Compose:**
```powershell
docker compose -f BE/docker-compose.yml up -d mysql_db phpmyadmin ai
```
> - phpMyAdmin: `http://localhost:8081` (`root` / `root`)
> - AI Healthcheck: `http://localhost:8000/health`
> *(Lần đầu container `ai` tải model HuggingFace sẽ mất ~1–2 phút và được cache bền vững trên volume `ai_hf_cache`.)*

**2. Chạy Backend Spring Boot (Terminal 1):**
```powershell
cd BE
.\mvnw.cmd spring-boot:run
```
> Kiểm tra xanh: `http://localhost:8085/api/actuator/health` · Swagger UI: `http://localhost:8085/api/swagger-ui.html`

**3. Chạy Frontend Mobile / Web (Terminal 2):**
```powershell
cd FE
npm install --legacy-peer-deps
npx expo start -c          # Quét QR bằng Expo Go trên điện thoại
# Hoặc chạy trực tiếp trên trình duyệt:
npm run web
```

**4. Chạy Admin Ops Portal (Terminal 3):**
```powershell
cd ADMIN
npm install
npm run dev
```

---

## 🎬 10. Dữ liệu & Tài khoản Demo nhanh

Chạy script **Master Seed idempotent** (chạy lặp lại bao nhiêu lần vẫn sạch và tự kiểm tra đối soát ví = `0` lệch):
```powershell
.\scripts\seed-demo.ps1
```

| Vai trò | Email | Mật khẩu | Dữ liệu sẵn có để demo |
|---|---|---|---|
| **Cá nhân chính (Mentor & Học viên)** | `demo.khoa@hourlink.vn` | `Demo@123` | Streak 4 tuần, 1 Quest sẵn sàng bấm nhận `+0.5 TC`, 2 buổi `UPCOMING` (Jitsi + Offline), chuỗi Follow-up 2 buổi, 4 bài đã chấm (biểu đồ điểm `7.5 → 8.5 → 9.4`), 1 bài chờ chấm AI Co-pilot. |
| **Cá nhân phụ** | `demo.baongoc@hourlink.vn` | `Demo@123` | Đối tác học/dạy tương tác Chat, nộp bài tập, đánh giá 5 sao (`NEW_RATING` SSE), check-in QR/OTP. |
| **Tổ chức Cộng đồng** | `org.techclub@hourlink.vn` / `org.xanh@hourlink.vn` | `Demo@123` | Quản lý 8 hoạt động cộng đồng & duyệt minh chứng cộng `BONUS` TC. |
| **Quản trị viên (`ADMIN/`)** | `admin@hourlink.vn` | *(mật khẩu admin local, mặc định `admin123`)* | Dashboard, 2 tranh chấp `DISPUTED` chờ phân xử Escrow, đối soát Ví `0` lệch, Audit Logs CSV, Broadcast SSE. |

Xem kịch bản trình diễn chi tiết từng phút tại [`docs/DEMO_PLAYBOOK.md`](./docs/DEMO_PLAYBOOK.md).

---

## 📁 11. Cấu trúc thư mục dự án

```
hourlink/
├── FE/                                # React Native Expo App (iOS / Android / Web)
│   ├── app/                           # Expo Router (60 file route: (auth), (tabs), appointment, assignment, chat, community, profile, report, legal)
│   ├── __tests__/                     # Jest unit tests (Offline DB, On-Device AI, Concierge, Queue, Grading, Calendar, SSE...)
│   ├── fastlane/                      # Fastlane Android build & auto-signing
│   └── src/
│       ├── ai/                        # onDeviceAi.ts & offlineAiConcierge.ts (On-Device Local AI)
│       ├── api/                       # 21 REST & SSE clients (axiosInstance, aichat, notificationStream, sse...)
│       ├── components/                # 35+ shared components (FloatingAiBubble, NotificationToast, ExploreRegionMap(.web), AppAlertModal...)
│       ├── domain/ · data/ · di/      # Clean Architecture 3 lớp + DI Container
│       ├── offline/                   # database.ts (SQLite 11 bảng), database.web.ts, syncManager.ts, queuePolicy.ts, NetworkContext.tsx
│       ├── screens/                   # 31 màn hình Presentation layer
│       ├── services/                  # pushNotifications.ts
│       ├── store/                     # Zustand stores (authStore, walletStore, notificationStore, chatStore)
│       ├── theme/                     # Material 3 ThemeContext, Dark/Light tokens, motion
│       └── utils/                     # 26 helper modules thuần + unit tests
│
├── ADMIN/                             # Admin Web Ops Suite (React 19 + Vite 6 + TypeScript)
│   └── src/
│       ├── api/                       # 13 API modules + axiosInstance (refresh rotation)
│       ├── components/                # AdminLayout, AdminErrorBoundary, Pagination, RegionPicker, ThemeToggle, Modal
│       ├── pages/                     # 12 trang quản trị (lazy-loaded)
│       └── store/ · types/ · utils/   # Auth store, CSV exporter, formatters
│
├── BE/                                # Spring Boot 3.2.5 Backend (Java 21)
│   ├── docker-compose.yml             # Stack hợp nhất: mysql_db + phpmyadmin + app + ai
│   ├── Dockerfile                     # Multi-stage Maven 3.9 + Amazon Corretto 21
│   └── src/
│       ├── main/java/com/hourlink/    # 21 domain packages:
│       │   ├── admin/ aichat/ aimatching/ appointment/ assignment/ auth/ chat/
│       │   ├── common/ community/ config/ gamification/ helprequest/ invitation/
│       │   └── notification/ practice/ rating/ report/ security/ skill/ user/ wallet/
│       ├── main/resources/db/migration/   # Flyway V1__..V7__*.sql (43 bảng)
│       └── test/                      # 280 JUnit 5 & Mockito unit/validation tests
│
├── AI/                                # FastAPI AI Matching Microservice (Python 3.11)
│   ├── Dockerfile                     # Python 3.11-slim + PyTorch CPU + Sentence-Transformers
│   ├── main.py                        # /health, /api/ai/predict-category, /api/ai/recommend
│   ├── hybrid_classifier.py           # Hybrid Ensemble TF-IDF + MiniLM-L12-v2
│   ├── schedule_scoring.py            # Tính điểm khớp lịch rảnh tuần
│   ├── model_category.pkl             # Model đã huấn luyện sẵn (v3, 6.471 mẫu)
│   └── test_*.py                      # Python unittest suite
│
├── scripts/seed-demo.ps1              # Script nạp dữ liệu demo đầy đủ (idempotent)
├── docs/                              # DEMO_PLAYBOOK.md, CICD_FASTLANE_GUIDE.md
├── PROJECT_TECHNICAL_DOCUMENTATION.md # Đặc tả kỹ thuật toàn diện & 30 câu hỏi vấn đáp
└── .github/workflows/                 # ci.yml (5 jobs) & fastlane-android-release.yml
```

---

## 🧪 12. Kiểm thử Tự động & CI/CD Pipeline

### Lệnh chạy kiểm thử cục bộ
```powershell
# 1. Frontend (TypeScript strict + 24 suites / 142 Jest tests)
cd FE; npm run typecheck; npm test -- --watchAll=false

# 2. Admin Web (oxlint + TypeScript + Vite production build)
cd ADMIN; npm run lint; npm run build

# 3. Backend (280 JUnit 5 & Flyway validation tests)
cd BE; .\mvnw.cmd test

# 4. AI Microservice (Python unittest)
cd AI; python -m unittest discover -s . -p "test_*.py" -v
```

### GitHub Actions Workflows (`.github/workflows/`)
| Workflow | Kích hoạt | Nhiệm vụ |
|---|---|---|
| **`ci.yml`** | Push / PR vào `main`, `develop` | **5 job chạy song song:**<br>1. `fe-typecheck-and-test` (Node 22 · `tsc` + Jest)<br>2. `admin-lint-and-build` (Node 22 · `oxlint` + `vite build`)<br>3. `be-test` (Java 21 Temurin · 280 JUnit tests)<br>4. `be-flyway-verify` (MySQL 8.0.40 thật · kiểm chứng cả DB trống `V1 → V7` và `baselineOnMigrate=true`)<br>5. `ai-test` (Python 3.11 · `unittest`) |
| **`fastlane-android-release.yml`** | Push tag `v*` *(VD `v1.0.0`)* hoặc chạy thủ công | Typecheck → `expo prebuild` → Fastlane build & tự ký số Android Keystore từ GitHub Secrets → xuất bản **GitHub Release** đính kèm **`hourlink-release.apk`** + mã kiểm toàn vẹn **SHA-256** |

---

## 🛠️ 13. Xử lý Lỗi thường gặp (Troubleshooting)

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý nhanh |
|---|---|---|
| **App báo `timeout of 15000ms exceeded`** khi đăng nhập | Backend chưa bật / bị treo breakpoint debug, hoặc sai IP LAN trong `FE/.env` trên điện thoại | Khởi động lại BE (`.\mvnw.cmd spring-boot:run`), kiểm tra `http://localhost:8085/api/actuator/health` trả `UP`, cập nhật đúng IPv4 máy tính trong `FE/.env`. |
| **Hibernate báo `Schema-validation: missing table [...]`** | Đã kéo code có migration mới nhưng chạy BE khi Flyway bị tắt hoặc DB cũ chưa migrate | Đảm bảo `FLYWAY_ENABLED=true` (mặc định) và khởi động lại BE để Flyway tự chạy `V1 → V7`. |
| **AI Co-pilot hiển thị `Gemini HTTP 503`** | Server Google Gemini quá tải tạm thời (không phải lỗi app) | Hệ thống tự fallback an toàn sang `hourlink-rule-copilot`; chờ 5–15 giây bấm lại để gọi Gemini bình thường. |
| **AI Matching chậm ở lần đầu bật Docker** | Container `hourlink_ai` đang tải model `MiniLM-L12-v2` lần đầu tiên | Chờ 1–2 phút đến khi `http://localhost:8000/health` trả `ok`; các lần sau model đã nằm trong volume `ai_hf_cache`. |
| **Expo Go hiện warning về `expo-notifications` Android** | Expo Go SDK 53+ giới hạn remote push Android (chỉ hỗ trợ đầy đủ trên Development/Release Build) | Bỏ qua được khi test trên Expo Go; thông báo nổi realtime **In-App SSE** vẫn hoạt động 100% trên cả Expo Go và Web. |

---

## 📚 14. Tài liệu tham khảo & License

- 📘 **Đặc tả kỹ thuật toàn diện & 30 câu hỏi vấn đáp:** [`PROJECT_TECHNICAL_DOCUMENTATION.md`](./PROJECT_TECHNICAL_DOCUMENTATION.md)
- 🎬 **Kịch bản Demo 5 phút & Master Seed:** [`docs/DEMO_PLAYBOOK.md`](./docs/DEMO_PLAYBOOK.md)
- 📦 **Hướng dẫn CI/CD & Fastlane Android Release:** [`docs/CICD_FASTLANE_GUIDE.md`](./docs/CICD_FASTLANE_GUIDE.md)
- 🔗 **Swagger UI (khi BE chạy):** `http://localhost:8085/api/swagger-ui.html`
- 💚 **Healthcheck:** `http://localhost:8085/api/actuator/health` · `http://localhost:8000/health`

### 📝 License
Dự án được xây dựng phục vụ mục đích học thuật (Đồ án Tốt nghiệp Đại học).
