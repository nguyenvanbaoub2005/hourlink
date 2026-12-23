# TÀI LIỆU ĐẶC TẢ KỸ THUẬT HỆ THỐNG — HOURLINK

> **Dự án:** HourLink — Nền tảng trao đổi kỹ năng bằng Tín dụng Thời gian (*Time Credit Skill Exchange Platform*)  
> **Cơ sở phân tích:** Phân tích trực tiếp trên source code thực tế tại nhánh `develop` (`BE/`, `FE/`, `ADMIN/`, `AI/`, `.github/workflows/`, `scripts/`).  
> **Mục đích tài liệu:** Phục vụ nghiên cứu kiến trúc, truy vết luồng xử lý từ UI xuống Database và chuẩn bị bảo vệ đồ án / thi vấn đáp kỹ thuật.

---

## MỤC LỤC

- [PHẦN I. TỔNG QUAN HỆ THỐNG](#phần-i-tổng-quan-hệ-thống)
- [PHẦN II. KIẾN TRÚC HỆ THỐNG](#phần-ii-kiến-trúc-hệ-thống)
- [PHẦN III. CẤU TRÚC SOURCE CODE](#phần-iii-cấu-trúc-source-code)
- [PHẦN IV. PHÂN TÍCH DATABASE](#phần-iv-phân-tích-database)
- [PHẦN V. PHÂN TÍCH API](#phần-v-phân-tích-api)
- [PHẦN VI. PHÂN TÍCH CHI TIẾT CÁC LUỒNG NGHIỆP VỤ](#phần-vi-phân-tích-chi-tiết-các-luồng-nghiệp-vụ)
- [PHẦN VII. CÁC CƠ CHẾ KỸ THUẬT QUAN TRỌNG](#phần-vii-các-cơ-chế-kỹ-thuật-quan-trọng)
- [PHẦN VIII. QUY TRÌNH CHẠY VÀ DEPLOYMENT](#phần-viii-quy-trình-chạy-và-deployment)
- [PHẦN IX. TỔNG HỢP KIẾN THỨC PHỤC VỤ THI VẤN ĐÁP](#phần-ix-tổng-hợp-kiến-thức-phục-vụ-thi-vấn-đáp)

---

## PHẦN I. TỔNG QUAN HỆ THỐNG

### 1.1. Mục đích và bài toán dự án giải quyết

**HourLink** giải quyết bài toán kết nối học tập và trao đổi kỹ năng theo mô hình **Ngân hàng Thời gian (*Time Banking*)**, hoàn toàn **không dùng tiền mặt**:

- Mỗi giờ hỗ trợ / chia sẻ kỹ năng được quy đổi công bằng thành **1.0 Time Credit (TC)**, không phân biệt kỹ năng lập trình, ngoại ngữ, thiết kế hay kỹ năng mềm.
- Khi đăng ký tài khoản mới, người dùng được cấp khởi đầu **5.0 TC** (`WalletService.initWallet`) để có thể đặt buổi học ngay, sau đó dạy/hỗ trợ người khác hoặc tham gia hoạt động tình nguyện cộng đồng do các Tổ chức/CLB mở để tích lũy thêm TC.
- Hệ thống giải quyết trọn vẹn các rủi ro thực tế của mô hình trao đổi kỹ năng ngang hàng (*Peer-to-Peer*):
  1. **Tìm đúng người phù hợp:** Dùng AI Microservice phân loại kỹ năng (Hybrid TF-IDF + Semantic Embedding) và gợi ý Mentor dựa trên **60% độ khớp ngữ nghĩa kỹ năng + 20% trùng khung giờ rảnh thực tế + 20% uy tín**.
  2. **Chống bùng kèo & lệch sổ cái:** Áp dụng cơ chế tạm giữ tín dụng (**Escrow `HOLD`**), chống đặt trùng giờ (*Double-Booking Guard*), xác thực bắt đầu buổi học bằng **QR / OTP**, xác nhận hoàn thành, và quy trình **phân xử tranh chấp (`DISPUTED`)** nguyên tử bởi Quản trị viên.
  3. **Đảm bảo chất lượng học tập:** Quản lý bài tập theo barem 8 mẫu, **AI Co-pilot** sinh đề & gợi ý chấm điểm, thống kê tiến bộ học tập (*Learning Analytics*), bài thực hành kỹ năng mềm cấp chứng nhận số (`HL-CERT-...`).
  4. **Trải nghiệm mượt trên di động & web:** Kiến trúc **Offline-First SQLite** trên Mobile, **On-Device AI** kiểm tra ảnh minh chứng tại thiết bị, **Chat Realtime Hybrid (MySQL + Firebase Firestore)**, **Thông báo nổi thời gian thực qua SSE**, và **Trợ lý AI bong bóng nổi** đọc dữ liệu cá nhân thật.

### 1.2. Các công nghệ và framework sử dụng (trích xuất từ file cấu hình thực tế)

| Thành phần | Công nghệ / Thư viện | Phiên bản thực tế | File khai báo | Vai trò trong hệ thống |
|---|---|---|---|---|
| **Backend (`BE/`)** | Java / Spring Boot | Java 21 / Spring Boot 3.2.5 | `BE/pom.xml` | Core REST API, SSE streaming, nghiệp vụ, bảo mật, scheduler |
| | Spring Security + Nimbus JOSE JWT | Spring Boot 3.2.5 / `nimbus-jose-jwt 9.37.3` | `BE/pom.xml` | Stateless JWT (HS512), RBAC (`ROLE_USER`, `ROLE_ORGANIZATION`, `ROLE_ADMIN`), Refresh Token Rotation |
| | Spring Data JPA / Hibernate | Spring Boot 3.2.5 (Hibernate 6.4) | `BE/pom.xml` | ORM, Pessimistic Lock (`FOR UPDATE`), `JpaSpecificationExecutor`, JPA Auditing |
| | Flyway + MySQL Connector | `flyway-core`, `flyway-mysql`, `mysql-connector-j` | `BE/pom.xml` | Quản lý phiên bản schema DB (`V1` → `V7`), xác thực `ddl-auto: validate` |
| | MapStruct + Lombok | `mapstruct 1.5.5.Final` | `BE/pom.xml` | Giảm boilerplate code và ánh xạ DTO/Entity |
| | SpringDoc OpenAPI (Swagger UI) | `2.3.0` | `BE/pom.xml` | Tự sinh tài liệu API tại `/api/swagger-ui.html` |
| | Spring Boot Actuator | Spring Boot 3.2.5 | `BE/pom.xml` | Healthcheck `/api/actuator/health` (liveness/readiness) & `/api/actuator/info` |
| | Cloudinary SDK (`cloudinary-http44`) | `1.36.0` | `BE/pom.xml` | Lưu trữ ảnh đại diện, minh chứng kỹ năng/cộng đồng, tệp bài tập/chat |
| | Firebase Admin SDK | `9.2.0` | `BE/pom.xml` | Xác thực Social Login ID Token & mirror tin nhắn chat sang Firestore realtime |
| | ZXing (`core`, `javase`) | `3.5.3` | `BE/pom.xml` | Hỗ trợ xử lý mã QR xác thực buổi hẹn |
| | Spring Mail (Gmail SMTP) | Spring Boot 3.2.5 | `BE/pom.xml` | Gửi email OTP 6 chữ số quên mật khẩu bất đồng bộ (`@Async`) |
| **Mobile & Web App (`FE/`)** | Expo SDK / React Native / React | Expo `~58.0.0`, RN `0.88.1`, React `19.3.0` | `FE/package.json` | Ứng dụng đa nền tảng iOS, Android và Web (Metro bundler) |
| | Expo Router | `~58.0.31` | `FE/package.json` | Điều hướng file-based routing (60 routes trong `FE/app/`) |
| | TypeScript | `~6.0.3` | `FE/package.json` | Static typing toàn bộ FE (`npm run typecheck`) |
| | Zustand + TanStack React Query | Zustand `^4.5.0`, Query `^5.0.0` | `FE/package.json` | Quản lý Global State (Auth, Wallet, Chat, Notification) & Server Cache |
| | Axios + `expo/fetch` | Axios `^1.7.0` | `FE/package.json` | REST HTTP client kèm auto-refresh JWT & SSE streaming (`text/event-stream`) |
| | `expo-sqlite` + NetInfo | `~58.0.17`, `12.0.1` | `FE/package.json` | Lưu trữ cục bộ Offline-First & đồng bộ hàng đợi khi có mạng lại |
| | Firebase JS SDK | `^12.16.0` | `FE/package.json` | Lắng nghe `onSnapshot` Firestore cho chat realtime |
| | `react-native-maps` + Leaflet (Web) | `1.29.11` / OSM keyless tiles | `FE/package.json` | Bản đồ Mentor theo khu vực (Native Maps trên mobile, OpenStreetMap + Leaflet trên Web) |
| | `expo-camera`, `expo-image-picker`, `expo-document-picker`, `expo-video`, `expo-notifications`, `expo-secure-store` | Expo SDK 58 | `FE/package.json` | Quét QR, upload đa phương tiện, phát video/audio in-app, nhắc hạn cục bộ, lưu token an toàn |
| | Jest + `jest-expo` + `babel-jest` | Jest `^30.5.2` | `FE/package.json` | Unit testing logic FE (23 suites / 130 tests) |
| **Admin Portal (`ADMIN/`)** | React + Vite + TypeScript | React `^19.2.8`, Vite `^6.4.3`, TS `~5.9.2` | `ADMIN/package.json` | Trang quản trị web tốc độ cao (SPA, code-splitting theo trang) |
| | TanStack Query + TanStack Table | Query `^5.101.4`, Table `^8.21.3` | `ADMIN/package.json` | Quản lý gọi API, cache, bảng dữ liệu phân trang/lọc |
| | Tailwind CSS + Lucide + Recharts | Tailwind `^3.4.19`, Recharts `^3.10.1` | `ADMIN/package.json` | UI hiện đại hỗ trợ Dark/Light Mode và biểu đồ Dashboard |
| | `oxlint` | `^0.16.12` | `ADMIN/package.json` | Static linter tốc độ cao trong CI |
| **AI Microservice (`AI/`)** | Python + FastAPI + Uvicorn | Python `3.11`, FastAPI `0.110.0`, Uvicorn `0.29.0` | `AI/requirements.txt` | HTTP Microservice phân loại danh mục & gợi ý Mentor |
| | `scikit-learn` + `sentence-transformers` | `1.4.1.post1`, `2.5.1` | `AI/requirements.txt` | Hybrid Classifier (TF-IDF + LogisticRegression) & `paraphrase-multilingual-MiniLM-L12-v2` |
| **Database & Infra** | MySQL + phpMyAdmin + Docker Compose | MySQL `8.0.40` | `BE/docker-compose.yml` | CSDL quan hệ chính, quản trị DB, đóng gói container đồng bộ |
| | GitHub Actions + Fastlane | Fastlane `~> 2.222.0` | `.github/workflows/` | CI 5 job tự động & đóng gói ký số Android APK/AAB |

### 1.3. Các thành phần chính của hệ thống

1. **`BE/` (Spring Boot Core Backend — Port `8085`, context-path `/api`):** Trung tâm xử lý toàn bộ nghiệp vụ, xác thực, quản lý giao dịch Time Credit nguyên tử, đẩy SSE realtime, mirror chat sang Firestore, gọi Python AI Service và Gemini API.
2. **`FE/` (Expo React Native Mobile & Web Client):** Ứng dụng dành cho người dùng cuối (Cá nhân & Tổ chức), hỗ trợ chạy trên iOS/Android (Expo Go / APK) và trình duyệt Web (Metro Web).
3. **`ADMIN/` (React Vite Admin Portal):** Cổng quản trị và vận hành dành riêng cho `ROLE_ADMIN` (Dashboard thống kê, quản lý người dùng/kỹ năng/yêu cầu/lịch hẹn/bài tập/cộng đồng, phân xử tranh chấp escrow, đối soát ví, báo cáo vi phạm, phát thông báo toàn hệ thống, nhật ký kiểm toán).
4. **`AI/` (Python FastAPI AI Microservice — Port `8000`):** Dịch vụ chuyên trách phân loại danh mục kỹ năng tiếng Việt từ mô tả nhu cầu (dataset 6.400 mẫu `hourlink_skill_dataset_v3.csv`) và chấm điểm ghép cặp ngữ nghĩa + lịch rảnh + uy tín.

### 1.4. Các loại người dùng và quyền hạn thực tế

Hệ thống định nghĩa 3 nhóm vai trò trong bảng `role` (khởi tạo tự động bởi `BE/src/main/java/com/hourlink/config/DataInitializer.java`) kết hợp trường `users.user_type`:

| Vai trò (`role_code`) | `user_type` | Đối tượng | Quyền hạn thực tế trong source code |
|---|---|---|---|
| **`ROLE_USER`** | `individual` | Học viên / Mentor cá nhân | Đăng kỹ năng chia sẻ & đính kèm minh chứng; thiết lập lịch rảnh theo tuần; tạo nhu cầu học & dùng AI Matching; khám phá & lọc bản đồ Mentor; gửi/phản hồi lời mời; đặt lịch hẹn, đặt tiếp buổi học 1-chạm (*Follow-up*), mở phòng học Jitsi, xuất lịch `.ics`/Google Calendar; xác thực QR/OTP, hoàn thành/báo tranh chấp; giao/nộp/chấm bài tập + AI Co-pilot + xem Learning Analytics; làm bài thực hành kỹ năng mềm & nhận chứng nhận số; chat 1-1; đăng ký hoạt động cộng đồng & gửi minh chứng; nhận thưởng nhiệm vụ tuần & xem Bảng Vinh danh; dùng Trợ lý AI nổi; gửi báo cáo/chặn người dùng. |
| **`ROLE_ORGANIZATION`** | `organization` | Tổ chức / CLB / Trường học | Mọi quyền cơ bản (hồ sơ, ví, chat, thông báo) **cộng thêm quyền quản trị hoạt động cộng đồng**: tạo/sửa/xóa/đóng/hủy hoạt động cộng đồng (`POST/PUT/DELETE/PATCH /community/activities`), xem danh sách người đăng ký & ảnh minh chứng, xác nhận tham gia cộng `BONUS` Time Credit hoặc đánh dấu vắng mặt (`POST /community/activities/{id}/participants/confirm|absent`). |
| **`ROLE_ADMIN`** | `admin` | Quản trị viên hệ thống | Toàn quyền truy cập cụm `/admin/**` (bảo vệ bởi `SecurityConfig` `.requestMatchers("/admin/**").hasAuthority("ROLE_ADMIN")` và `@PreAuthorize("hasAuthority('ROLE_ADMIN')")` trên từng Controller): Dashboard, CRUD/khóa/cảnh cáo/reset mật khẩu người dùng, quản lý kỹ năng/danh mục/yêu cầu, xem toàn bộ lịch hẹn & **phân xử tranh chấp Escrow (`DISPUTED`)**, giám sát bài tập, đóng/hủy hoạt động cộng đồng, xử lý báo cáo vi phạm, đối soát/điều chỉnh Ví Time Credit, gửi Broadcast toàn hệ thống (DB + SSE + Expo Push), xem Audit Logs & xuất CSV. |

### 1.5. Những chức năng đã triển khai & Ghi chú trung thực về thành phần chưa kết nối

**Các nhóm chức năng đã triển khai đầy đủ (end-to-end):**
1. Xác thực tài khoản (Đăng ký tặng 5 TC, Đăng nhập Email/Password, Firebase Social Login, JWT Refresh Token Rotation, Quên mật khẩu qua OTP Email 6 số + thu hồi toàn bộ JWT cũ).
2. Quản lý Hồ sơ, Kỹ năng chia sẻ (kèm minh chứng Cloudinary), Lịch rảnh theo tuần (`user_availability_slot`) và Nhu cầu hỗ trợ (`help_request`).
3. Khám phá Mentor: Bộ lọc nâng cao (Danh mục, Hình thức, Rảnh theo Thứ trừ giờ đã có lịch hẹn, Khu vực, Sắp xếp uy tín) + **Bản đồ Mentor theo 63 tỉnh/thành** (vùng làm mờ ~1km bảo vệ riêng tư).
4. **AI Matching thông minh**: Dự đoán danh mục từ mô tả (`Hybrid TF-IDF + Semantic Embedding`) và gợi ý Mentor theo trọng số `60% kỹ năng + 20% lịch rảnh thật + 20% uy tín`.
5. Lời mời & Vòng đời Lịch hẹn: Gửi/chấp nhận/từ chối/đổi lịch lời mời; đặt lịch có kiểm tra chống trùng giờ; tạm giữ Escrow (`HOLD`); phòng học 1-chạm Jitsi Meet; xuất lịch `.ics` & Google Calendar; check-in QR/OTP; hoàn thành tự động chuyển TC (`SPEND`/`EARN`); đặt tiếp buổi học 1-chạm (*Follow-up Booking*).
6. Phân xử Tranh chấp (`DISPUTED`) & Giải phóng Time Credit Escrow nguyên tử (`REFUND_FULL`, `RELEASE_TO_PROVIDER`, `SPLIT_ESCROW`) kèm kiểm tra bất biến sổ cái ví.
7. Hệ thống Bài tập & Đánh giá năng lực: 8 mẫu barem, giao/nộp/chấm/sửa điểm trong 24h, upload tệp ≤ 50MB + xem trước video/audio/PDF in-app, **AI Co-pilot** sinh đề & gợi ý chấm điểm, **Learning Analytics & Portfolio**, bài thực hành kỹ năng mềm & chứng nhận số (`HL-CERT-...`).
8. Chat 1-1 Realtime Hybrid (MySQL + Firebase Firestore), đề xuất đổi lịch trong chat, thu hồi tin nhắn (≤ 10 phút), xóa phía tôi, chặn & báo cáo tin nhắn.
9. Hoạt động Cộng đồng (Tổ chức tạo → Cá nhân đăng ký → Nộp ảnh minh chứng kèm **On-Device AI** phân tích chất lượng → Tổ chức duyệt cộng `BONUS` TC) & theo dõi Tổ chức.
10. Gamification: Chuỗi tuần (*Streaks*), 3 Nhiệm vụ Tuần (*Quests* thưởng +0.5 TC/nhiệm vụ, chống nhận trùng qua `idempotency_key`), Bảng Vinh danh Cộng đồng (*Leaderboard*), Đánh giá 4 tiêu chí & Hệ thống Huy hiệu (*Badges*).
11. **Trợ lý AI Cá nhân hóa bong bóng nổi** (đọc dữ liệu thật từ MySQL + Gemini SSE Streaming + Action Cards + Context-Aware Fallback).
12. **Thông báo Thời gian thực trong App qua SSE** (phủ đủ 30/30 `NotificationType`, kể cả Admin Broadcast & Rating), Banner nổi Heads-up (Web Portal / Mobile SafeArea + hàng đợi FIFO), Expo Push & nhắc hạn cục bộ.
13. **Offline-First SQLite** trên Mobile (11 bảng cache: Yêu cầu, Lịch hẹn có lọc đúng lịch sắp tới `selectUpcomingAppointmentsForHome`, Thông báo, Bài tập, Ví, Kỹ năng, Danh mục, Kết quả AI gợi ý + hàng đợi đồng bộ `SyncManager` cho Đăng yêu cầu, Gửi lời mời `SEND_INVITATION` & Đánh giá), **On-Device Local AI** (`onDeviceAi.ts` + `offlineAiConcierge.ts`) & Cổng Quản trị **ADMIN Ops Suite** (12 trang, Dark/Light Mode, Audit Logs, Broadcasts, xuất CSV).

> **Ghi chú minh bạch các thành phần khai báo khung nhưng chưa kết nối nghiệp vụ (theo Quy tắc 9):**
> 1. **WebSocket (`spring-boot-starter-websocket`):** Có khai báo dependency trong `BE/pom.xml` và mở path `/ws/**` trong `SecurityConfig.java`, nhưng **không có class cấu hình `@EnableWebSocketMessageBroker` hay `@MessageMapping` nào trong source code**. Toàn bộ giao tiếp thời gian thực hiện tại dùng **Firebase Firestore** (cho Chat) và **Server-Sent Events — SSE** (cho Thông báo & Trợ lý AI).
> 2. **3 bảng/Entity khung chưa được Service nào ghi dữ liệu:** `ai_match_suggestion` (`AiMatchSuggestion`), `organization_profile` (`OrganizationProfile`), và `system_stat_snapshot` (`SystemStatSnapshot`) chỉ mới kế thừa `BaseEntity` (`id`, `created_at`, `updated_at`) và có Repository cơ bản. Thực tế AI Matching tính trực tiếp qua Python service, Tổ chức dùng `users.user_type = 'organization'`, và Dashboard thống kê truy vấn tổng hợp trực tiếp từ DB.
> 3. **Đăng nhập bằng số điện thoại:** Màn `FE/src/screens/auth/LoginScreen.tsx` ghi chú rõ BE chỉ hỗ trợ đăng nhập bằng Email (và Social Login), chưa hỗ trợ đăng nhập bằng SĐT.
> 4. **Tính năng ẩn toàn bộ hồ sơ / tự động xóa tài khoản:** Màn `FE/src/screens/profile/PrivacyScreen.tsx` ghi rõ chưa có trong phiên bản hiện tại.

---

## PHẦN II. KIẾN TRÚC HỆ THỐNG

### 2.1. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart TB
    subgraph Clients["Tầng Client (Người dùng & Quản trị)"]
        FE["FE Mobile & Web\n(Expo SDK 58 / React Native 0.88\nExpo Router + Zustand + SQLite Offline)"]
        ADMIN["ADMIN Web Portal\n(React 19 + Vite 6 + Tailwind\nTanStack Query & Table + Recharts)"]
    end

    subgraph Edge["Tầng Giao tiếp & Bảo mật (Spring Security Filter Chain)"]
        CORS["CORS Filter\n(localhost / LAN / Expo Go)"]
        JWT["JwtFilter\n(Verify HS512 JWT + Lock/Delete\n+ passwordChangedAt check)"]
        RL["RateLimitingFilter\n(/auth/* theo IP, AI theo User/IP)"]
    end

    subgraph Backend["BE Spring Boot 3.2.5 Modular Monolith (Port 8085, /api)"]
        CTRL["29 REST & SSE Controllers\n(198 Endpoints + Swagger UI)"]
        SVC["Business Services & 4 @Scheduled Jobs\n(@Transactional + afterCommit hooks)"]
        REPO["Spring Data JPA Repositories\n(Hibernate 6 + Pessimistic Lock)"]
    end

    subgraph Data["Tầng Lưu trữ & AI Nội bộ"]
        MYSQL["MySQL 8.0.40\n(43 Tables, Flyway V1-V7\nddl-auto: validate)"]
        AI["AI Microservice\n(Python 3.11 + FastAPI :8000\nTF-IDF + MiniLM-L12-v2)"]
    end

    subgraph External["Dịch vụ bên ngoài (External Services)"]
        GEMINI["Google Gemini API\n(SSE Chat + AI Co-pilot)"]
        FB["Firebase\n(Auth ID Token + Firestore Chat Realtime)"]
        CLOUD["Cloudinary\n(Media & Attachments ≤ 50MB)"]
        SMTP["Gmail SMTP\n(Email OTP Quên mật khẩu)"]
        EXPO["Expo Push API\n(Push Notification di động)"]
        JITSI["Jitsi Meet & OpenStreetMap\n(Phòng học Online & Bản đồ Web)"]
    end

    FE -->|"HTTPS/HTTP REST + SSE"| CORS
    ADMIN -->|"HTTPS/HTTP REST"| CORS
    FE -.->|"Firestore onSnapshot"| FB
    FE -.->|"Phòng học / Tiles"| JITSI

    CORS --> JWT --> RL --> CTRL
    CTRL --> SVC --> REPO --> MYSQL

    SVC -->|"REST HTTP (:8000)"| AI
    SVC -->|"HTTPS SSE / REST"| GEMINI
    SVC -->|"Admin SDK (fail-soft)"| FB
    SVC -->|"Multipart Upload"| CLOUD
    SVC -->|"@Async SMTP"| SMTP
    SVC -->|"afterCommit Push"| EXPO
```

### 2.2. Kiến trúc Frontend (`FE/` & `ADMIN/`)

**1. Ứng dụng Mobile & Web (`FE/`):**
- **File-based Routing (`FE/app/`):** Sử dụng Expo Router với 60 màn hình chia theo nhóm `(auth)`, `(tabs)`, `appointment/`, `assignment/`, `chat/`, `community/`, `profile/`, `report/`, `legal/`.
- **Root Layout bảo vệ toàn cục (`FE/app/_layout.tsx`):** Khởi tạo `installWebAlertBridge()` (cầu nối mọi `Alert.alert` trên Web sang `AppAlertModal` qua `ReactDOM.createPortal`), bọc `QueryClientProvider` → `NetworkProvider` → `AppThemeProvider` → `AppErrorBoundary`, gắn route guard tự chuyển hướng chưa đăng nhập về `/(auth)/login`, đồng thời mount các overlay toàn app: `FloatingAiBubble`, `NotificationToast` (SSE), `AppAlertModal`, `OfflineBanner`.
- **Clean Architecture 3 lớp kết hợp DI Container (`FE/src/domain/`, `FE/src/data/`, `FE/src/di/container.ts`):** Tách biệt Domain Entities, Repository Interfaces, UseCases (`LoginUseCase`, `GetProfileUseCase`, `GetMyHelpRequestsUseCase`, `GetAppointmentsUseCase`, `GetAiSuggestionsUseCase`) và Repository Implementations (`AuthRepositoryImpl`, `HelpRequestRepositoryImpl`, `AppointmentRepositoryImpl`, `AiMatchingRepositoryImpl`, `AssignmentRepositoryImpl`).
- **State Management phân tầng:**
  - `Zustand` (`FE/src/store/`): `authStore` (user, token, role, logout), `walletStore`, `notificationStore` (danh sách, `unreadCount`, `realtimeConnected`), `chatStore` (`totalUnread`).
  - `SecureStorage` (`FE/src/utils/secureStorage.ts`): dùng `expo-secure-store` trên Native và `localStorage` trên Web.
- **Offline-First Architecture (`FE/src/offline/`):**
  - Native dùng SQLite thật (`database.ts` qua `expo-sqlite` với 11 bảng cache & hàng đợi `offline_sync_queue`); Web dùng bản tương thích an toàn (`database.web.ts` trên `localStorage`).
  - `NetworkContext.tsx` theo dõi `NetInfo`, tự kích hoạt `SyncManager.syncPendingActions()` khi mạng khôi phục, phân loại lỗi mạng vs lỗi nghiệp vụ qua `queuePolicy.ts`; Trang chủ lọc đúng lịch sắp tới gần nhất (`selectUpcomingAppointmentsForHome`) tránh lẫn lịch sử cũ khi offline.
- **Platform-specific Splitting (`.web.tsx` vs `.tsx`):** Các module phụ thuộc native như bản đồ (`ExploreRegionMap.web.tsx`, `MapPickerModal.web.tsx`), portal modal/toast (`AppAlertPortal.web.tsx`, `NotificationToastPortal.web.tsx`) và SQLite (`database.web.ts`) được tách riêng file `.web.*` để Metro tự đóng gói đúng mã cho từng nền tảng.
- **On-Device / Offline Local AI (`FE/src/ai/`):**
  - `onDeviceAi.ts`: phân tích ảnh minh chứng (chất lượng ảnh, tỷ lệ khung, từ khóa/ML Kit OCR tùy chọn), phân loại danh mục cục bộ (`classifySkillOnDevice` dùng trên `post.tsx`), lọc Khám phá ngoại tuyến (`filterLocalSkills` trên `explore.tsx`) và xếp hạng Mentor cục bộ (`recommendHelpersOnDevice` — 60% kỹ năng · 20% lịch rảnh · 20% uy tín trên `AiSuggestScreen.tsx`).
  - `offlineAiConcierge.ts`: Trợ lý AI cục bộ đọc trực tiếp cache SQLite/`localStorage` (Ví TC, 10 giao dịch gần nhất, Lịch hẹn, Bài tập, Yêu cầu, Mentor đã lưu) kèm Action Cards khi mất mạng hoặc BE lỗi `5xx` (tích hợp chung trong `AiChatPanel.tsx`).

**2. Cổng Quản trị (`ADMIN/`):**
- SPA xây dựng bằng React 19 + Vite 6 + `react-router-dom` v7 (`ADMIN/src/App.tsx`), áp dụng `React.lazy` + `Suspense` để code-splitting toàn bộ 12 trang.
- Bọc toàn cục bằng `QueryClientProvider` + `AdminErrorBoundary` + `react-hot-toast`.
- Lớp `ADMIN/src/api/axiosInstance.ts` đồng bộ cơ chế Refresh Token Rotation + hàng đợi request (`failedQueue`) tương tự `FE`.

### 2.3. Kiến trúc Backend (`BE/`)

- **Kiến trúc Modular Monolith phân theo Domain:** Tổ chức thành 21 package nghiệp vụ độc lập (`admin`, `aichat`, `aimatching`, `appointment`, `assignment`, `auth`, `chat`, `common`, `community`, `config`, `gamification`, `helprequest`, `invitation`, `notification`, `practice`, `rating`, `report`, `security`, `skill`, `user`, `wallet`).
- **Phân tầng chuẩn (Layered Architecture) trong từng module:**
  - `controller`: tiếp nhận HTTP Request, kiểm tra `@Valid`, kiểm tra `@PreAuthorize`, ủy quyền xuống Service, bọc kết quả trong `ApiResponse<T>` (hoặc `ResponseEntity<Page<T>>` cho phần lớn endpoint Admin).
  - `service`: xử lý toàn bộ luật nghiệp vụ, quản lý giao dịch `@Transactional`, đồng bộ sự kiện sau commit (`TransactionSynchronizationManager.afterCommit`).
  - `repository`: kế thừa `JpaRepository` (và `JpaSpecificationExecutor` cho lọc động nhiều điều kiện), định nghĩa `@Query` và `@Lock(PESSIMISTIC_WRITE)`.
  - `entity` & `dto` (`request`/`response`) & `enums`: tách biệt hoàn toàn Entity DB với DTO giao tiếp bên ngoài.
- **Tác vụ nền định kỳ (`@EnableScheduling`):** 4 scheduler chạy ngầm tự động (vòng đời lịch hẹn 60s, nhắc hạn bài tập 5 phút, vòng đời hoạt động cộng đồng 60s, heartbeat SSE 25s).

### 2.4. Kiến trúc Database

- **DBMS:** MySQL 8.0.40 (`utf8mb4_unicode_ci`), kết nối qua HikariCP (`maximum-pool-size: 10`, `minimum-idle: 5`).
- **Khóa chính UUID `BINARY(16)`:** Hầu hết Entity kế thừa `BaseEntity` (`@GeneratedValue(strategy = GenerationType.UUID)`, `@CreatedDate`, `@LastModifiedDate` qua `AuditingEntityListener` bật bởi `JpaConfig`).
- **Schema Governance:** Quản lý 100% bằng **Flyway (`V1` → `V7`)** kèm `spring.jpa.hibernate.ddl-auto: validate` (mọi sai lệch giữa Entity và SQL đều bị chặn ngay lúc khởi động và trong CI job `be-flyway-verify`).

### 2.5. Authentication & Authorization

- **Stateless JWT (HMAC-SHA512 / `HS512`):** Không lưu Session phía server (`SessionCreationPolicy.STATELESS`). Access Token sống **24 giờ** (`86400s`), Refresh Token sống **7 ngày** (`604800s`), chứa claim `sub` (email), `scope` (danh sách `ROLE_*`), `type` (`access`/`refresh`), `jti` (UUID), `iat`, `exp`.
- **Thu hồi Token kép:**
  1. `invalidated_token`: lưu `jti` của token đã logout hoặc refresh token cũ vừa xoay vòng (*Refresh Token Rotation*).
  2. `users.password_changed_at`: mọi token có `iat < password_changed_at` bị từ chối tức thì trong `JwtFilter` và `AuthService.refreshToken` khi người dùng đổi/đặt lại mật khẩu.
- **Kiểm tra trạng thái tài khoản thời gian thực:** `JwtFilter` truy vấn DB kiểm tra `isLocked` / `isDeleted` và đọc lại `role` hiện hành ở mỗi request, nên việc Admin khóa tài khoản có hiệu lực ngay lập tức mà không chờ JWT hết hạn.

### 2.6. Giao tiếp giữa các thành phần & Dịch vụ bên ngoài

| Kênh giao tiếp | Giao thức / Công nghệ | Mục đích & Chính sách chịu lỗi (*Fail-soft*) |
|---|---|---|
| `FE` / `ADMIN` ↔ `BE` | HTTP/HTTPS REST JSON (`/api/**`) | Mọi thao tác CRUD, nghiệp vụ, thống kê; tự refresh JWT khi gặp `401`. |
| `FE` ↔ `BE` (Thông báo) | **SSE (`GET /api/notifications/stream`)** | Đẩy tức thì thông báo mới & `unreadCount`; tự reconnect backoff (1.5s → 30s) + fallback poll 60s khi mất kết nối. |
| `FE` ↔ `BE` (Trợ lý AI) | **SSE (`POST /api/ai-chat/stream`)** | Stream từng token văn bản (`event: token`) + thẻ hành động (`event: actions`) trên Java 21 Virtual Threads. |
| `BE` ↔ `AI` Microservice | HTTP REST nội bộ (`http://ai:8000` / `localhost:8000`) | Phân loại danh mục (`/api/ai/predict-category`) và gợi ý ghép cặp (`/api/ai/recommend`). |
| `BE` ↔ Google Gemini | HTTPS REST / SSE (`generativelanguage.googleapis.com`) | AI Concierge & AI Co-pilot bài tập; nếu thiếu `GEMINI_API_KEY` hoặc lỗi mạng → tự rơi về **Context-Aware Fallback** (vẫn đọc dữ liệu thật từ MySQL). |
| `BE` & `FE` ↔ Firebase | Firebase Admin SDK + Firestore Client SDK | MySQL là nguồn sự thật (*ground truth*); Firestore mirror tin nhắn để chat realtime (**fail-soft**: mất Firebase chat vẫn chạy qua REST + polling). |
| `BE` ↔ Cloudinary | HTTPS Multipart | Lưu trữ media/tài liệu; xóa tệp theo `public_id`. |
| `BE` ↔ Gmail SMTP | SMTP STARTTLS (Port 587, `@Async`) | Gửi mã OTP 6 chữ số đặt lại mật khẩu. |
| `BE` ↔ Expo Push | HTTPS REST (`exp.host/--/api/v2/push/send`) | Đẩy thông báo tới thiết bị iOS/Android đã đăng ký token (`user_push_tokens`), chạy `afterCommit`. |

---

## PHẦN III. CẤU TRÚC SOURCE CODE

### 3.1. Tổng quan thư mục gốc

```text
hourlink/
├── BE/                      # Backend Spring Boot 3.2.5 (Java 21, 21 modules, 29 controllers)
├── FE/                      # Mobile & Web App (Expo SDK 58 / React Native 0.88, 60 routes)
├── ADMIN/                   # Admin Web Portal (React 19 + Vite 6, 12 pages)
├── AI/                      # Python FastAPI AI Matching Service (TF-IDF + MiniLM-L12-v2)
├── .github/workflows/       # CI 5 jobs (ci.yml) & Fastlane Android Release (fastlane-android-release.yml)
├── scripts/                 # Script nạp dữ liệu demo idempotent (seed-demo.ps1)
└── docs/                    # Tài liệu hướng dẫn CI/CD Fastlane & Kịch bản Demo 5 phút
```

### 3.2. Bảng phân tích chi tiết từng tầng & thành phần

| Thành phần | Đường dẫn thực tế | Số lượng / File tiêu biểu | Nhiệm vụ chính |
|---|---|---|---|
| **Entry Point BE** | `BE/src/main/java/com/hourlink/HourLinkApplication.java` | 1 class | Khởi động Spring Boot, bật `@EnableAsync` và `@EnableScheduling`. |
| **Controller (BE)** | `BE/src/main/java/com/hourlink/*/controller/*Controller.java` | 29 Controllers (198 endpoints) | Tiếp nhận HTTP Request/SSE, kiểm tra `@Valid`, bảo vệ RBAC `@PreAuthorize`, định dạng `ApiResponse` hoặc `ResponseEntity<Page>`. |
| **Service (BE)** | `BE/src/main/java/com/hourlink/*/service/*Service.java` | ~45 Services + 1 Scheduler (`AssignmentReminderScheduler`) | Xử lý toàn bộ nghiệp vụ, khóa bi quan ví, quản lý transaction `@Transactional`, gửi thông báo `afterCommit`, gọi AI/Gemini/Cloudinary/Firebase/Email. |
| **Repository (BE)** | `BE/src/main/java/com/hourlink/*/repository/*Repository.java` | 40+ Interfaces | Truy vấn MySQL qua Spring Data JPA, JPQL tổng hợp thống kê, `Specification` lọc đa điều kiện, `@Lock(PESSIMISTIC_WRITE)` trên `WalletRepository`. |
| **Entity / Model (BE)** | `BE/src/main/java/com/hourlink/*/entity/*.java` | 43 `@Entity` classes | Ánh xạ 1-1 tới 43 bảng MySQL; đa số kế thừa `common/entity/BaseEntity.java` (UUID `BINARY(16)` + `created_at` + `updated_at`). |
| **DTO (BE)** | `BE/src/main/java/com/hourlink/*/dto/{request,response}/*.java` | ~150+ DTO classes/records | Tách biệt contract HTTP khỏi Entity DB, chứa annotation Jakarta Validation (`@NotBlank`, `@Email`, `@Min`, `@Max`, `@Size`, `@NotNull`). |
| **Config (BE)** | `BE/src/main/java/com/hourlink/config/*.java` | `SecurityConfig`, `JpaConfig`, `DataInitializer`, `CloudinaryConfig`, `FirebaseConfig`, `SwaggerConfig` | Cấu hình Spring Security + CORS, JPA Auditing, seed role/admin/8 danh mục mặc định lúc startup, khởi tạo SDK bên thứ 3 và OpenAPI Bearer Auth. |
| **Security (BE)** | `BE/src/main/java/com/hourlink/security/*.java` | `JwtFilter`, `JwtService`, `CustomUserDetailsService`, `RateLimitingFilter`, `RateLimitService`, `RateLimitProperties` | Giải mã & xác thực JWT, kiểm tra khóa/xóa/`password_changed_at`, giới hạn tần suất request theo sliding window cho `/auth/*` và endpoint AI. |
| **Common / Exception (BE)** | `BE/src/main/java/com/hourlink/common/` | `GlobalExceptionHandler`, `AppException`, `ErrorCode`, `ApiResponse`, `PagedResponse`, `SecurityUtil`, `CloudinaryService`, `EmailService`, `FirebaseService` | Bắt lỗi tập trung toàn hệ thống, chuẩn hóa JSON trả về, tiện ích đọc principal hiện tại và dịch vụ dùng chung. |
| **Database Migrations** | `BE/src/main/resources/db/migration/V1..V7__*.sql` | 7 file SQL Flyway | Định nghĩa toàn bộ 43 bảng, khóa ngoại, unique constraints và composite indexes cho truy vấn & scheduler. |
| **Frontend Routing (`FE/app/`)** | `FE/app/` | 60 file `.tsx` (`_layout.tsx`, `(auth)/*`, `(tabs)/*`, `appointment/*`, `assignment/*`, `chat/*`, `community/*`, `profile/*`, `report/*`, `notifications.tsx`) | Khai báo màn hình theo cấu trúc thư mục Expo Router, route guard đăng nhập và mount global overlays. |
| **Frontend API & Stores (`FE/src/`)** | `FE/src/api/` (21 file), `FE/src/store/` (4 file) | `axiosInstance.ts`, `notificationStream.ts`, `aichat.ts`, `sse.ts`, `authStore.ts`, `walletStore.ts`, `notificationStore.ts`, `chatStore.ts` | Gọi REST API kèm auto-refresh JWT, đọc luồng SSE trên Web & Expo Go, lưu trạng thái toàn cục Zustand. |
| **Frontend Clean Architecture** | `FE/src/domain/`, `FE/src/data/`, `FE/src/di/container.ts` | 5 Entities, 5 Repository Interfaces/Impls, 5 UseCases | Đóng gói logic truy cập dữ liệu kết hợp fallback Offline SQLite và ánh xạ `EntityMapper`. |
| **Frontend UI & Utils** | `FE/src/screens/` (31), `FE/src/components/` (35), `FE/src/utils/` (26), `FE/src/theme/` (4) | `AppErrorBoundary`, `AppAlertModal` + `AppAlertPortal.web`, `NotificationToast` + `NotificationToastPortal.web`, `FloatingAiBubble`, `ExploreRegionMap(.web)`, `AttachmentPreviewModal`, `calendarActions`, `shareText`, `navigation` | Thành phần giao diện tái sử dụng, tương thích Web/Mobile, dark/light Material 3 theme, bộ lọc/bản đồ/lịch/thông báo. |
| **Frontend Offline & Edge AI** | `FE/src/offline/` (7), `FE/src/ai/{onDeviceAi,offlineAiConcierge}.ts`, `FE/src/services/pushNotifications.ts` | `database(.web).ts`, `NetworkContext.tsx`, `syncManager.ts`, `queuePolicy.ts`, `onDeviceAi.ts`, `offlineAiConcierge.ts` | Lưu cache 11 bảng SQLite, đồng bộ hàng đợi offline (`CREATE_HELP_REQUEST`, `SEND_INVITATION`, `RATING`), nhắc hạn cục bộ, phân tích ảnh, lọc/matching Mentor cục bộ & Trợ lý AI cục bộ offline. |
| **Admin Web (`ADMIN/src/`)** | `ADMIN/src/{api,components,pages,store,types,utils}/` | 13 file API, 7 component chung (`AdminLayout`, `AdminErrorBoundary`, `Modal`, `Pagination`, `RegionPicker`, `Logo`, `ThemeToggle`), 12 trang trong `pages/` | Quản trị toàn hệ thống: Dashboard, Users, UserDetail, Skills, Reports, Wallet, Appointments (Dispute), Assignments, Community, AuditLogs, Broadcasts, Login. |
| **AI Microservice (`AI/`)** | `AI/main.py`, `AI/hybrid_classifier.py`, `AI/schedule_scoring.py`, `AI/train_evaluate.py` | 4 module chính + 2 test suite (`test_hybrid_classifier.py`, `test_schedule_scoring.py`) + `model_category.pkl` | Huấn luyện & phục vụ phân loại 8 danh mục kỹ năng và tính điểm gợi ý ghép cặp có tính trùng lịch rảnh. |

---

## PHẦN IV. PHÂN TÍCH DATABASE

Hệ thống sử dụng **MySQL 8.0.40** (`hourlink_db`, charset `utf8mb4_unicode_ci`) quản lý chặt chẽ qua **7 Flyway migrations (`V1` → `V7`)** tại `BE/src/main/resources/db/migration/`, tổng cộng **43 bảng** khớp 1-1 với **43 JPA `@Entity`** (được Hibernate kiểm định mỗi lần khởi động qua `ddl-auto: validate`). Hầu hết bảng dùng khóa chính `id BINARY(16)` (UUID) kế thừa từ `BaseEntity` kèm `created_at` và `updated_at`.

### 4.1. Danh mục đầy đủ 43 bảng dữ liệu, khóa và ràng buộc

#### Nhóm 1: Người dùng, Phân quyền, Xác thực & Lịch rảnh (7 bảng)

| Bảng | Entity (`BE/...`) | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `users` | `user/entity/User` | Lưu tài khoản Cá nhân, Tổ chức, Admin: `full_name`, `email`, `phone`, `password_hash`, `region`, `occupation`, `languages`, `avatar_url`, `bio`, `user_type` (`individual`/`organization`/`admin`), `reputation_score`, `completed_sessions`, `cancel_rate`, `is_verified`, `is_locked`, `is_deleted`, `warning_count`, `admin_notes`, `auth_provider`, `provider_id`, `password_changed_at` (V5). | PK: `id`; UQ: `email`, `phone` |
| `role` | `user/entity/Role` | Danh mục vai trò: `role_name`, `role_code` (`ROLE_USER`, `ROLE_ORGANIZATION`, `ROLE_ADMIN`), `description`. | PK: `role_id`; UQ: `role_code` |
| `user_role` | `user/entity/UserRole` | Bảng trung gian N-N giữa `users` và `role`, lưu `assigned_at`. | PK: `id`; FK: `user_id → users`, `role_id → role` |
| `invalidated_token` | `auth/entity/InvalidatedToken` | Blacklist các `jti` (JWT ID) đã logout hoặc refresh token cũ sau xoay vòng; kèm `expiry_time`. | PK: `id` (`VARCHAR`) |
| `user_verification` | `auth/entity/UserVerification` | Phiên OTP quên mật khẩu qua email (mở rộng ở V5): `channel`, `purpose` (`PASSWORD_RESET`), `otp_code_hash` (BCrypt), `reset_token_hash`, `attempt_count`, `expires_at`, `reset_token_expires_at`, `verified_at`, `consumed_at`. | PK: `id`; FK: `user_id → users (ON DELETE CASCADE)`; IDX: `(user_id, purpose, created_at)` |
| `user_availability_slot` | `user/entity/UserAvailabilitySlot` | Lịch rảnh lặp lại theo tuần (V3): `day_of_week` (`1..7`, Thứ 2 → CN), `start_time`, `end_time`, `is_active`. | PK: `id`; FK: `user_id → users` |
| `organization_profile` | `user/entity/OrganizationProfile` | **Bảng khung (chưa kết nối nghiệp vụ):** chỉ gồm `id`, `created_at`, `updated_at`. Thông tin tổ chức hiện lưu trực tiếp ở bảng `users`. | PK: `id` |

#### Nhóm 2: Kỹ năng & Nhu cầu Hỗ trợ (4 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `skill_category` | `skill/entity/SkillCategory` | 8 danh mục kỹ năng hệ thống (Lập trình, Ngôn ngữ, Thiết kế, Kinh doanh, Giáo dục, Sức khỏe, Nghệ thuật, Khác): `name`, `description`, `is_deleted`. | PK: `id` |
| `skill` | `skill/entity/Skill` | Kỹ năng chia sẻ của Mentor: `name`, `description`, `level`, `format` (`ONLINE`/`OFFLINE`/`BOTH`), `duration`, `free_time`, `region`, `status` (`VISIBLE`/`HIDDEN`/deleted). | PK: `id`; FK: `user_id → users`, `category_id → skill_category` |
| `skill_attachment` | `skill/entity/SkillAttachment` | Minh chứng/chứng chỉ đính kèm cho kỹ năng trên Cloudinary: `file_url`, `public_id`, `original_name`, `file_type` (`IMAGE`/`DOCUMENT`), `file_size`, `is_deleted`. | PK: `id`; FK: `skill_id → skill` |
| `help_request` | `helprequest/entity/HelpRequest` | Nhu cầu cần học của học viên: `title`, `description`, `current_level`, `format`, `desired_time`, `duration`, `region`, `time_credit_amount`, `status` (`SEARCHING`/`ASSIGNED`/`COMPLETED`/`CANCELLED`/`DELETED`), `response_count`. | PK: `id`; FK: `requester_id → users`, `category_id → skill_category` |

#### Nhóm 3: Lời mời, Lịch hẹn, Xác thực buổi học & Tranh chấp (5 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `invitation` | `invitation/entity/Invitation` | Lời mời hỗ trợ giữa 2 bên: `message`, `proposed_time`, `duration`, `status` (`PENDING`/`ACCEPTED`/`REJECTED`/`RESCHEDULED`/`CANCELLED`), `counter_time`. | PK: `id`; FK: `sender_id → users`, `receiver_id → users`, `skill_id → skill`, `help_request_id → help_request` |
| `appointment` | `appointment/entity/Appointment` | Lịch hẹn học 1-1: `title`, `description`, `appointment_date`, `start_time`, `end_time`, `meeting_type`, `location_or_link`, `time_credit_amount`, `notes`, `status` (`PENDING`/`CONFIRMED`/`UPCOMING`/`IN_PROGRESS`/`COMPLETED`/`CANCELLED`/`DISPUTED`/`RESCHEDULED`), `cancel_reason`, `reschedule_proposed_time`. Hỗ trợ chuỗi buổi học liên tiếp qua tự tham chiếu `previous_appointment_id`. | PK: `id`; FK: `provider_id`, `receiver_id`, `proposed_by → users`, `invitation_id → invitation`, `skill_id → skill`, `previous_appointment_id → appointment`; IDX (V2): `(status, appointment_date)` |
| `appointment_verification` | `appointment/entity/AppointmentVerification` | Mã xác thực bắt đầu buổi học: `method` (`QR`/`OTP`), `code`, `expires_at`, `verified_at`. | PK: `id`; FK: `appointment_id → appointment`, `generated_by`, `verified_by → users` |
| `appointment_completion` | `appointment/entity/AppointmentCompletion` | Bản ghi xác nhận hoàn thành từ từng bên: `actual_duration_minutes`, `content_completed`, `has_issue`, `issue_description`, `confirmed_at`. | PK: `id`; FK: `appointment_id → appointment`, `user_id → users`; UQ: `(appointment_id, user_id)` |
| `dispute` | `appointment/entity/Dispute` | Hồ sơ tranh chấp buổi hẹn & kết quả phân xử Escrow (V6): `reason`, `status` (`OPEN`/`RESOLVED`), `resolution_type` (`REFUND_FULL`/`RELEASE_TO_PROVIDER`/`SPLIT_ESCROW`), `refund_amount`, `provider_payout_amount`, `resolution_note`, `resolved_at`. | PK: `id`; FK: `appointment_id → appointment`, `opened_by`, `resolved_by → users`; UQ: `appointment_id`; IDX: `(status, created_at)` |

#### Nhóm 4: Ví Time Credit & Sổ cái Giao dịch (2 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `wallet` | `wallet/entity/Wallet` | Ví 1-1 của người dùng: `balance` (khả dụng), `held_amount` (đang tạm giữ Escrow), `total_earned` (tổng đã nhận), `total_used` (tổng đã chi). | PK: `id`; FK & UQ: `user_id → users` |
| `wallet_transaction` | `wallet/entity/WalletTransaction` | Sổ cái bất biến (*Ledger*): `type` (`BONUS`/`HOLD`/`RELEASE`/`SPEND`/`EARN`/`ADMIN_ADJUST`), `amount`, `balance_after`, `description`, `reference_type`, `idempotency_key`. | PK: `id`; FK: `wallet_id → wallet`, `appointment_id → appointment`; UQ: `idempotency_key` |

> **Bất biến sổ cái Ví (*Wallet Ledger Invariant*):** Mọi nghiệp vụ ví trong `WalletService` và kiểm toán tại `WalletRepository.getOverview()` luôn bảo toàn phương trình:
> `balance + held_amount = total_earned - total_used` (sai số cho phép `< 0.009`), đồng thời `balance >= 0` và `held_amount >= 0`.

#### Nhóm 5: Bài tập, Nộp bài, Chấm điểm & Chứng nhận Kỹ năng mềm (5 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `assignment` | `assignment/entity/Assignment` | Bài tập Mentor giao gắn với 1 lịch hẹn: `order_index`, `title`, `description`, `assignment_type`, `is_required`, `grading_mode` (`SCORE`/`PASS_FAIL`/`RUBRIC`), `max_score`, `passing_score`, `max_attempts`, `attempt_count`, `due_at`, `allow_late_submission`, `status`, `attachments_json`, `latest_score`, `latest_submitted_at`, `graded_at`, `is_deleted`. | PK: `id`; FK: `appointment_id → appointment`, `mentor_id`, `learner_id → users`; IDX (V2): `(is_deleted, status, due_at)` & `(is_deleted, status, latest_submitted_at)` |
| `assignment_criterion` | `assignment/entity/AssignmentCriterion` | Các tiêu chí trong barem chấm điểm của bài tập: `title`, `description`, `max_score`, `weight`, `order_index`. | PK: `id`; FK: `assignment_id → assignment` |
| `assignment_submission` | `assignment/entity/AssignmentSubmission` | Từng lần nộp bài của học viên: `attempt_number`, `content`, `submission_link`, `attachments_json`, `submitted_at`, `is_late`, `score`, `passed`, `mentor_feedback`, `graded_at`, `grade_edited_at`. | PK: `id`; FK: `assignment_id → assignment` |
| `submission_criterion_score` | `assignment/entity/SubmissionCriterionScore` | Điểm chi tiết theo từng tiêu chí barem cho mỗi lần nộp bài: `score`, `note`. | PK: `id`; FK: `submission_id → assignment_submission`, `criterion_id → assignment_criterion` |
| `skill_practice_assessment` | `practice/entity/SkillPracticeAssessment` | Bài thực hành kỹ năng mềm & Chứng nhận kỹ năng số: `prompt_title`, `prompt_content`, `submission_text`, `submission_link`, `communication_score`, `application_score`, `confidence_score`, `average_score`, `status`, `certificate_code` (`HL-CERT-...`), `issued_at`. | PK: `id`; FK: `appointment_id → appointment`, `learner_id`, `mentor_id → users`; UQ: `appointment_id`, `certificate_code` |

#### Nhóm 6: Chat 1-1, Chặn người dùng & Báo cáo Vi phạm (5 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `conversation` | `chat/entity/Conversation` | Cuộc trò chuyện 1-1 cá nhân hoặc trao đổi hoạt động cộng đồng: `personal_pair_key`, `last_message_preview`, `last_message_at`, `hidden_for_user_one`, `hidden_for_user_two`, `unread_count_one`, `unread_count_two`. | PK: `id`; FK: `user_one_id`, `user_two_id → users`, `invitation_id → invitation`, `community_activity_id → community_activity`; UQ: `invitation_id`, `personal_pair_key`, `(community_activity_id, user_two_id)` |
| `chat_message` | `chat/entity/ChatMessage` | Tin nhắn nguồn sự thật (MySQL): `content`, `message_type` (`TEXT`/`IMAGE`/`DOCUMENT`/`LOCATION`/`MEETING_LINK`/`RESCHEDULE`), `attachment_url`, `attachment_public_id`, `attachment_name`, `latitude`, `longitude`, `is_read`, `is_recalled`, `deleted_for_sender`, `deleted_for_receiver`. | PK: `id`; FK: `conversation_id → conversation`, `sender_id → users` |
| `chat_report` | `chat/entity/ChatReport` | Báo cáo tin nhắn vi phạm kèm ảnh chụp nội dung (`message_snapshot`), `reason`, `description`, `status`, `admin_note`. | PK: `id`; FK: `reporter_id`, `reported_user_id → users`, `message_id → chat_message` |
| `user_block` | `chat/entity/UserBlock` | Danh sách chặn giữa 2 người dùng (`blocker_id`, `blocked_id`, `reason`). | PK: `id`; FK: `blocker_id`, `blocked_id → users`; UQ: `(blocker_id, blocked_id)` |
| `report` | `report/entity/Report` | Báo cáo chung (người dùng, kỹ năng, bài đăng, hoạt động): `reporter_id`, `target_id`, `target_type`, `reason`, `description`, `evidence_urls`, `status`, `admin_note`. | PK: `id` (tham chiếu logic qua UUID `reporter_id`/`target_id`) |

#### Nhóm 7: Hoạt động Cộng đồng (4 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `community_activity` | `community/entity/CommunityActivity` | Hoạt động tình nguyện do Tổ chức tạo: `title`, `description`, `location`, `start_time`, `end_time`, `max_participants`, `credit_reward`, `status` (`OPEN`/`CLOSED`/`COMPLETED`/`CANCELLED`). | PK: `id`; FK: `organizer_id → users` |
| `activity_participant` | `community/entity/ActivityParticipant` | Đăng ký tham gia hoạt động: `status` (`REGISTERED`/`CONFIRMED`/`ABSENT`/`CANCELLED`), `actual_hours`, `credit_awarded`, `confirm_note`, `evidence_note`, `evidence_submitted_at`. | PK: `id`; FK: `activity_id → community_activity`, `user_id → users`; UQ: `(activity_id, user_id)` |
| `activity_evidence` | `community/entity/ActivityEvidence` | Tối đa 5 ảnh minh chứng tham gia của từng người đăng ký: `file_url`, `public_id`, `original_name`, `file_size`. | PK: `id`; FK: `participant_id → activity_participant` |
| `community_organization_follow` | `community/entity/OrganizationFollow` | Quan hệ theo dõi Tổ chức để nhận thông báo hoạt động mới (`COMMUNITY_NEW_ACTIVITY`). | PK: `id`; FK: `follower_id`, `organization_id → users`; UQ: `(follower_id, organization_id)` |

#### Nhóm 8: Đánh giá, Huy hiệu, Gamification & Thông báo (6 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `rating` | `rating/entity/Rating` | Đánh giá 2 chiều sau buổi học `COMPLETED`: 4 tiêu chí (`punctuality_score`, `attitude_score`, `communication_score`, `quality_score`), `overall_stars`, `comment`. | PK: `id`; FK: `appointment_id → appointment`, `reviewer_id`, `reviewee_id → users`; UQ: `(appointment_id, reviewer_id)` |
| `badge` | `user/entity/Badge` | Danh mục huy hiệu (`SESSION_1..50`, `TOP_RATED`, ...): `code`, `category`, `level_val`, `name`, `description`, `icon_url`. | PK: `id`; UQ: `code` |
| `user_badge` | `user/entity/UserBadge` | Huy hiệu người dùng đạt được kèm `awarded_at`. | PK: `id`; FK: `user_id → users`, `badge_id → badge`; UQ: `(user_id, badge_id)` |
| `user_quest_claim` | `gamification/entity/UserQuestClaim` | Ghi nhận lượt nhận thưởng nhiệm vụ tuần (V7): `quest_code`, `period_key` (VD `2026-W52`), `reward_tc` (`0.5`), `claimed_at`. | PK: `id`; FK: `user_id → users`; UQ: `(user_id, quest_code, period_key)` |
| `notification` | `notification/entity/Notification` | Thông báo trong app (30 loại `NotificationType`): `type`, `title`, `body`, `reference_id`, `is_read`. | PK: `id`; FK: `user_id → users`, `actor_id → users`; IDX (V2): `(user_id, is_read, created_at)` |
| `user_push_tokens` | `notification/entity/UserPushToken` | Expo Push Token đăng ký theo thiết bị: `token`, `platform` (`IOS`/`ANDROID`), `device_name`, `last_active_at`. | PK: `id`; FK: `user_id → users`; UQ: `token` |

#### Nhóm 9: Quản trị, Kiểm toán & Bảng khung (5 bảng)

| Bảng | Entity | Mục đích & Các cột trọng yếu | PK / FK / Ràng buộc quan trọng |
|---|---|---|---|
| `admin_action_log` | `admin/entity/AdminActionLog` | Nhật ký kiểm toán tập trung (mở rộng ở V4): `admin_email`, `admin_name`, `action_type`, `target_type`, `target_id`, `target_label`, `summary`, `details`. | PK: `id`; FK: `admin_id → users`; 4 composite indexes theo thời gian/admin/action/target |
| `admin_broadcast` | `admin/entity/AdminBroadcast` | Lịch sử phát thông báo toàn hệ thống (V4): `title`, `body`, `audience` (`ALL`/`INDIVIDUAL`/`ORGANIZATION`), `send_push`, `recipient_count`, `push_queued_count`. | PK: `id`; FK: `admin_id → users` |
| `user_admin_actions` | `admin/entity/UserAdminAction` | Lịch sử tác động trực tiếp lên tài khoản user (cảnh cáo, khóa, mở khóa): `action_type`, `reason` (đã được backfill sang `admin_action_log` ở V4). | PK: `id`; FK: `user_id → users`, `admin_id → users` |
| `ai_match_suggestion` | `aimatching/entity/AiMatchSuggestion` | **Bảng khung (chưa kết nối nghiệp vụ):** chỉ có `id`, `created_at`, `updated_at`. | PK: `id` |
| `system_stat_snapshot` | `admin/entity/SystemStatSnapshot` | **Bảng khung (chưa kết nối nghiệp vụ):** chỉ có `id`, `created_at`, `updated_at`. | PK: `id` |

### 4.2. Quan hệ cốt lõi & Sơ đồ ERD (Mermaid)

- **1-1:** `users — wallet`, `appointment — dispute`, `appointment — skill_practice_assessment`, `invitation — conversation` (khi tạo từ lời mời).
- **1-N:** `users — skill`, `users — help_request`, `users — user_availability_slot`, `wallet — wallet_transaction`, `appointment — assignment`, `assignment — assignment_criterion`, `assignment — assignment_submission`, `conversation — chat_message`, `community_activity — activity_participant`, `activity_participant — activity_evidence`, `appointment — appointment` (chuỗi *Follow-up* qua `previous_appointment_id`).
- **N-N (qua bảng trung gian):** `users ↔ role` (`user_role`), `users ↔ badge` (`user_badge`), `users ↔ users` (`user_block`, `community_organization_follow`).

```mermaid
erDiagram
    users ||--o{ user_role : has
    role ||--o{ user_role : assigned_to
    users ||--|| wallet : owns
    wallet ||--o{ wallet_transaction : records
    users ||--o{ user_availability_slot : schedules
    users ||--o{ user_verification : verifies
    users ||--o{ skill : teaches
    skill_category ||--o{ skill : categorizes
    skill ||--o{ skill_attachment : has_evidence
    users ||--o{ help_request : requests
    skill_category ||--o{ help_request : categorizes
    users ||--o{ invitation : sends_or_receives
    skill ||--o{ invitation : targets
    help_request ||--o{ invitation : links
    invitation ||--o{ appointment : creates
    users ||--o{ appointment : participates
    appointment ||--o| appointment : follow_up_from
    appointment ||--o{ appointment_verification : verifies_start
    appointment ||--o{ appointment_completion : confirms
    appointment ||--o| dispute : may_have
    appointment ||--o{ wallet_transaction : settles
    appointment ||--o{ assignment : contains
    assignment ||--o{ assignment_criterion : defines
    assignment ||--o{ assignment_submission : receives
    assignment_submission ||--o{ submission_criterion_score : scores
    appointment ||--o| skill_practice_assessment : certifies
    appointment ||--o{ rating : rated_by
    users ||--o{ user_badge : earns
    badge ||--o{ user_badge : awarded_as
    users ||--o{ user_quest_claim : claims
    users ||--o{ conversation : chats_in
    conversation ||--o{ chat_message : contains
    users ||--o{ community_activity : organizes
    community_activity ||--o{ activity_participant : enrolls
    activity_participant ||--o{ activity_evidence : attaches
    users ||--o{ notification : receives
    users ||--o{ user_push_tokens : registers
    users ||--o{ admin_action_log : audited_by
    users ||--o{ admin_broadcast : broadcasts
```

---

## PHẦN V. PHÂN TÍCH API

Toàn bộ API của Backend có tiền tố `context-path: /api` (Port mặc định `8085`), tổng cộng **29 Controllers / 198 endpoints** (được đối chiếu khớp 100% với `FE/src/api/` và `ADMIN/src/api/`), cộng thêm **3 endpoints** của AI Microservice (`:8000`).

### 5.1. Danh sách đầy đủ API theo từng Module

#### 1. Auth & Quên mật khẩu (`auth/controller/AuthController.java` — Public `/api/auth/**`, Rate Limit 20 req/60s theo IP)

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `POST` | `/api/auth/login` | Đăng nhập Email/Password | `LoginRequest` | `ApiResponse<AuthResponse>` | `AuthController` → `AuthService.authenticate` |
| `POST` | `/api/auth/register` | Đăng ký mới (+5 TC) | `RegisterRequest` | `ApiResponse<AuthResponse>` | `AuthController` → `AuthService.register` |
| `POST` | `/api/auth/social-login` | Đăng nhập Google/Apple (Firebase) | `SocialLoginRequest` | `ApiResponse<AuthResponse>` | `AuthController` → `AuthService.socialLogin` |
| `POST` | `/api/auth/introspect` | Kiểm tra token còn hợp lệ | `IntrospectRequest` | `ApiResponse<IntrospectResponse>` | `AuthController` → `AuthService.introspect` |
| `POST` | `/api/auth/refresh` | Xoay vòng Refresh Token | `RefreshRequest` | `ApiResponse<AuthResponse>` | `AuthController` → `AuthService.refreshToken` |
| `POST` | `/api/auth/logout` | Đăng xuất & blacklist `jti` | `LogoutRequest` | `ApiResponse<Void>` | `AuthController` → `AuthService.logout` |
| `POST` | `/api/auth/forgot-password` | Gửi OTP 6 số qua Email | `ForgotPasswordRequest` | `ApiResponse<ForgotPasswordResponse>` | `AuthController` → `PasswordResetService` |
| `POST` | `/api/auth/verify-otp` | Xác minh OTP, cấp `resetToken` | `VerifyOtpRequest` | `ApiResponse<VerifyOtpResponse>` | `AuthController` → `PasswordResetService` |
| `POST` | `/api/auth/reset-password` | Đặt mật khẩu mới & thu hồi JWT cũ | `ResetPasswordRequest` | `ApiResponse<Void>` | `AuthController` → `PasswordResetService` |

#### 2. Người dùng & Lịch rảnh (`UserController.java`, `UserAvailabilityController.java`)

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `GET` | `/api/users/profile` | Xem hồ sơ bản thân | — | `ApiResponse<UserDto>` | `UserController` → `UserService` |
| `PUT` | `/api/users/profile` | Cập nhật hồ sơ cá nhân | `UpdateProfileRequest` | `ApiResponse<UserDto>` | `UserController` → `UserService` |
| `POST` | `/api/users/change-password` | Đổi mật khẩu (thu hồi JWT cũ) | `ChangePasswordRequest` | `ApiResponse<Void>` | `UserController` → `UserService` |
| `GET` | `/api/users/{id}` | Xem hồ sơ công khai Mentor/User | Path `id` | `ApiResponse<PublicProfileResponse>` | `UserController` → `UserService` |
| `GET` | `/api/users/me/availability` | Lấy lịch rảnh tuần của tôi | — | `ApiResponse<List<AvailabilitySlotResponse>>` | `UserAvailabilityController` → `UserAvailabilityService` |
| `PUT` | `/api/users/me/availability` | Thay thế toàn bộ lịch rảnh tuần | `UpdateAvailabilityRequest` | `ApiResponse<List<AvailabilitySlotResponse>>` | `UserAvailabilityController` → `UserAvailabilityService` |
| `GET` | `/api/users/{id}/availability/weekly` | Xem lịch rảnh tuần của người khác | Path `id` | `ApiResponse<List<AvailabilitySlotResponse>>` | `UserAvailabilityController` → `UserAvailabilityService` |
| `GET` | `/api/users/{id}/availability` | Xem khung giờ trống/bận theo ngày | Query `date` | `ApiResponse<DayAvailabilityResponse>` | `UserAvailabilityController` → `UserAvailabilityService` |

#### 3. Kỹ năng & Nhu cầu hỗ trợ (`SkillController.java`, `HelpRequestController.java`)

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `POST` | `/api/skill` | Đăng kỹ năng chia sẻ | `SkillRequest` | `ApiResponse<SkillResponse>` | `SkillController` → `SkillService` |
| `GET` | `/api/skill/my-skills` | Danh sách kỹ năng của tôi | — | `ApiResponse<List<SkillResponse>>` | `SkillController` → `SkillService` |
| `PUT` | `/api/skill/{id}` | Cập nhật kỹ năng | `SkillRequest` | `ApiResponse<SkillResponse>` | `SkillController` → `SkillService` |
| `PATCH` | `/api/skill/{id}/toggle-visibility` | Bật/ẩn hiển thị kỹ năng | Path `id` | `ApiResponse<SkillResponse>` | `SkillController` → `SkillService` |
| `DELETE` | `/api/skill/{id}` | Xóa kỹ năng | Path `id` | `ApiResponse<Void>` | `SkillController` → `SkillService` |
| `GET` | `/api/skill/categories` | Danh sách danh mục kỹ năng | — | `ApiResponse<List<SkillCategoryResponse>>` | `SkillController` → `SkillService` |
| `GET` | `/api/skill/search` | Tìm kiếm & lọc Mentor (kể cả `availableDayOfWeek=1..7`) | Query `keyword, categoryId, format, region, availableDayOfWeek` | `ApiResponse<List<SkillResponse>>` | `SkillController` → `SkillService` |
| `POST` | `/api/skill/{id}/attachments` | Upload minh chứng kỹ năng (`multipart/form-data`) | `file` | `ApiResponse<SkillAttachmentResponse>` | `SkillController` → `SkillAttachmentService` |
| `GET` | `/api/skill/{id}/attachments` | Lấy danh sách minh chứng kỹ năng | Path `id` | `ApiResponse<List<SkillAttachmentResponse>>` | `SkillController` → `SkillAttachmentService` |
| `DELETE` | `/api/skill/attachments/{attachmentId}` | Xóa minh chứng (DB + Cloudinary) | Path `attachmentId` | `ApiResponse<Void>` | `SkillController` → `SkillAttachmentService` |
| `POST` | `/api/help-request` | Tạo yêu cầu cần hỗ trợ | `HelpRequestRequest` | `ApiResponse<HelpRequestResponse>` | `HelpRequestController` → `HelpRequestService` |
| `GET` | `/api/help-request/my-requests` | Yêu cầu của tôi | — | `ApiResponse<List<HelpRequestResponse>>` | `HelpRequestController` → `HelpRequestService` |
| `PUT` | `/api/help-request/{id}` | Cập nhật yêu cầu | `HelpRequestRequest` | `ApiResponse<HelpRequestResponse>` | `HelpRequestController` → `HelpRequestService` |
| `DELETE` | `/api/help-request/{id}` | Xóa yêu cầu | Path `id` | `ApiResponse<Void>` | `HelpRequestController` → `HelpRequestService` |
| `PUT` | `/api/help-request/{id}/close` | Đóng yêu cầu | Path `id` | `ApiResponse<HelpRequestResponse>` | `HelpRequestController` → `HelpRequestService` |

#### 4. AI Matching, AI Concierge SSE & Python AI Microservice

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `POST` | `/api/ai-matching/predict-category` | Dự đoán danh mục + gợi ý form từ mô tả | `PredictCategoryRequest` | `ApiResponse<PredictCategoryResponse>` | `AimatchingController` → `AimatchingService` → AI `:8000` |
| `GET` | `/api/ai-matching/recommend/{helpRequestId}` | Gợi ý Mentor (60% kỹ năng + 20% lịch rảnh + 20% uy tín) | Path `helpRequestId` | `ApiResponse<List<AiRecommendationResponse>>` | `AimatchingController` → `AimatchingService` + `ScheduleOverlapService` |
| `POST` | `/api/ai-chat/stream` | Trợ lý AI Cá nhân hóa đọc DB thật (SSE, Rate Limit 15/60s) | `ChatStreamRequest` | `SseEmitter` (`token`, `actions`, `done`, `error`) | `AiChatController` → `AiChatService` + `AiUserContextService` |
| `GET` | `http://ai:8000/health` | Healthcheck AI Microservice | — | JSON status & model readiness | `AI/main.py` |
| `POST` | `http://ai:8000/api/ai/predict-category` | Hybrid TF-IDF + MiniLM phân loại danh mục | `PredictCategoryRequest` | `PredictCategoryResponse` | `AI/main.py` + `hybrid_classifier.py` |
| `POST` | `http://ai:8000/api/ai/recommend` | Tính độ tương đồng cosine + lịch rảnh + uy tín | `RecommendRequest` | `RecommendResponse` | `AI/main.py` + `schedule_scoring.py` |

#### 5. Lời mời & Lịch hẹn (`InvitationController.java`, `AppointmentController.java`)

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `POST` | `/api/invitation` | Gửi lời mời hỗ trợ | `InvitationRequest` | `ApiResponse<InvitationResponse>` | `InvitationController` → `InvitationService` |
| `GET` | `/api/invitation/sent` | Lời mời đã gửi | — | `ApiResponse<List<InvitationResponse>>` | `InvitationController` → `InvitationService` |
| `GET` | `/api/invitation/received` | Lời mời nhận được | — | `ApiResponse<List<InvitationResponse>>` | `InvitationController` → `InvitationService` |
| `GET` | `/api/invitation/{id}` | Chi tiết lời mời | Path `id` | `ApiResponse<InvitationResponse>` | `InvitationController` → `InvitationService` |
| `PUT` | `/api/invitation/{id}/respond` | Chấp nhận / Từ chối / Đổi giờ lời mời | `RespondInvitationRequest` | `ApiResponse<InvitationResponse>` | `InvitationController` → `InvitationService` |
| `PUT` | `/api/invitation/{id}/cancel` | Hủy lời mời đã gửi | Path `id` | `ApiResponse<InvitationResponse>` | `InvitationController` → `InvitationService` |
| `POST` | `/api/appointment` *(hoặc `/appointments`)* | Tạo lịch hẹn (kiểm tra trùng lịch) | `CreateAppointmentRequest` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` |
| `POST` | `/api/appointment/{id}/follow-up` | Đặt tiếp buổi học 1-chạm (*Follow-up*) | `CreateFollowUpAppointmentRequest` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` |
| `GET` | `/api/appointment` *(`/my`, `/my-appointments`)* | Danh sách lịch hẹn theo tab phân trang | Query `tab, page, size` | `ApiResponse<Page<AppointmentResponse>>` | `AppointmentController` → `AppointmentService` |
| `GET` | `/api/appointment/{id}` | Chi tiết lịch hẹn | Path `id` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` |
| `PUT` | `/api/appointment/{id}/respond` | `CONFIRM` (HOLD TC) / `CANCEL` (RELEASE TC) / `RESCHEDULE` | `RespondAppointmentRequest` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` + `WalletService` |
| `POST` | `/api/appointment/{id}/generate-meeting-room` | Tạo phòng học Jitsi 1-chạm | Path `id` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` |
| `POST` | `/api/appointment/{id}/generate-verification` *(`/qr`, `/otp`)* | Sinh mã QR/OTP bắt đầu buổi học | Path `id` | `ApiResponse<AppointmentVerificationResponse>` | `AppointmentController` → `AppointmentService` |
| `POST` | `/api/appointment/{id}/verify-code` *(`/verify-otp`, `/verify-qr`)* | Xác thực QR/OTP → `IN_PROGRESS` | `VerifyCodeRequest` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` |
| `POST` | `/api/appointment/{id}/confirm-completion` *(`/confirm-complete`)* | Xác nhận hoàn thành (chuyển TC) hoặc mở `DISPUTED` | `ConfirmCompletionRequest` | `ApiResponse<AppointmentResponse>` | `AppointmentController` → `AppointmentService` + `WalletService` |

#### 6. Ví Time Credit, Bài tập & Thực hành Chứng nhận (`WalletController`, `AssignmentController`, `PracticeCertificateController`)

| Method | Endpoint | Chức năng | Request | Response | File xử lý |
|---|---|---|---|---|---|
| `GET` | `/api/wallet` | Thông tin số dư ví (`balance`, `heldAmount`, `totalEarned`, `totalUsed`) | — | `ApiResponse<WalletResponse>` | `WalletController` → `WalletService` |
| `GET` | `/api/wallet/transactions` | Lịch sử giao dịch phân trang | Query `page, size` | `ApiResponse<Page<WalletTransactionResponse>>` | `WalletController` → `WalletService` |
| `GET` | `/api/assignments/templates` | 8 bộ mẫu barem chấm điểm | Query `categoryName` | `ApiResponse<List<BaremTemplateResponse>>` | `AssignmentController` → `AssignmentService` |
| `POST` | `/api/assignments/appointment/{appointmentId}` | Mentor giao bài tập | `CreateAssignmentRequest` | `ApiResponse<AssignmentDetailResponse>` | `AssignmentController` → `AssignmentService` |
| `GET` | `/api/assignments/appointment/{appointmentId}` | Bài tập theo buổi hẹn | Path `appointmentId` | `ApiResponse<AppointmentAssignmentsSummaryResponse>` | `AssignmentController` → `AssignmentService` |
| `POST` | `/api/assignments/appointment/{appointmentId}/attachments` | Upload tệp đính kèm bài tập (≤ 50MB) | `file` (`multipart`) | `ApiResponse<AttachmentDto>` | `AssignmentController` → `AssignmentService` |
| `GET` | `/api/assignments/my` | Danh sách bài tập theo `role` (`LEARNER`/`MENTOR`) & `tab` | Query `role, tab` | `ApiResponse<List<AssignmentResponse>>` | `AssignmentController` → `AssignmentService` |
| `GET` | `/api/assignments/my/summary` | Đếm badge bài cần làm / chờ chấm | — | `ApiResponse<AssignmentDashboardSummaryResponse>` | `AssignmentController` → `AssignmentService` |
| `GET` | `/api/assignments/my/analytics` | Thống kê tiến bộ & hồ sơ học tập | Query `role` | `ApiResponse<AssignmentAnalyticsResponse>` | `AssignmentController` → `AssignmentService` |
| `GET` / `PUT` / `DELETE` | `/api/assignments/{assignmentId}` | Xem chi tiết / Sửa / Xóa mềm bài tập | `CreateAssignmentRequest` | `ApiResponse<AssignmentDetailResponse>` / `Void` | `AssignmentController` → `AssignmentService` |
| `PATCH` | `/api/assignments/{assignmentId}/deadline` | Gia hạn hạn nộp | `UpdateDeadlineRequest` | `ApiResponse<AssignmentDetailResponse>` | `AssignmentController` → `AssignmentService` |
| `PATCH` | `/api/assignments/{assignmentId}/grant-attempt` | Cấp thêm lượt nộp | Path `assignmentId` | `ApiResponse<AssignmentDetailResponse>` | `AssignmentController` → `AssignmentService` |
| `POST` | `/api/assignments/{assignmentId}/submit` | Học viên nộp bài | `SubmitAssignmentRequest` | `ApiResponse<AssignmentDetailResponse>` | `AssignmentController` → `AssignmentService` |
| `POST` | `/api/assignments/ai/generate` | AI Co-pilot sinh đề & barem (Rate Limit 15/60s) | `AiGenerateAssignmentRequest` | `ApiResponse<AiGeneratedAssignmentResponse>` | `AssignmentController` → `AssignmentAiService` |
| `POST` | `/api/assignments/{assignmentId}/submissions/{submissionId}/ai-suggest-grade` | AI Co-pilot gợi ý chấm điểm (Rate Limit 15/60s) | Path IDs | `ApiResponse<AiGradeSuggestionResponse>` | `AssignmentController` → `AssignmentAiService` |
| `POST` | `/api/assignments/{assignmentId}/submissions/{submissionId}/grade` | Mentor chấm điểm / sửa trong 24h | `GradeSubmissionRequest` | `ApiResponse<AssignmentDetailResponse>` | `AssignmentController` → `AssignmentService` |
| `GET` / `POST` | `/api/practice/appointment/{appointmentId}` + `/assign`, `/submit`, `/grade` | Luồng bài thực hành kỹ năng mềm & cấp chứng nhận | `Assign/Submit/GradePracticeRequest` | `ApiResponse<PracticeAssessmentResponse>` | `PracticeCertificateController` → `PracticeCertificateService` |
| `GET` | `/api/practice/ai-template`, `/certificates/my`, `/certificates/issued`, `/certificates/verify/{code}` | Gợi ý đề, xem & xác thực chứng nhận số `HL-CERT-...` | Query / Path `code` | `ApiResponse<...>` | `PracticeCertificateController` → `PracticeCertificateService` |

#### 7. Chat 1-1, Cộng đồng, Đánh giá, Gamification, Thông báo & Báo cáo

| Module / Controller | Số API | Các Endpoint chính |
|---|---|---|
| **Chat (`ChatController`, `/api/chat`)** | 22 | `GET /firebase-token`; `POST /conversations/from-invitation/{id}`; `POST /conversations/from-community/{id}`; `GET /conversations`, `/{id}`, `/{id}/messages`; `POST /conversations/{id}/messages`, `/attachments` (multipart), `/reschedule`; `PUT /conversations/{id}/read`, `/hide`; `GET /unread-count`; `PUT /messages/{id}/recall`, `/delete-for-me`; `POST /messages/{id}/report`; `GET /reports/my`, `/reports/my/{id}`, `/reports/admin` (`ROLE_ADMIN`); `PATCH /reports/admin/{id}/status` (`ROLE_ADMIN`); `POST /block`, `DELETE /block/{userId}`, `GET /blocked`. |
| **Community (`CommunityController`, `/api/community`)** | 21 | `POST/PUT/DELETE /activities`, `PATCH /activities/{id}/close|cancel`; `GET /activities`, `/feed`, `/all` (Org/Admin), `/mine`, `/{id}`; `POST/DELETE /organizations/{id}/follow`, `GET /organizations/following`; `POST/DELETE /activities/{id}/register`, `GET /my-registrations`, `/activities/{id}/my-participation`; `POST /activities/{id}/evidence` (multipart ≤ 5 ảnh); `GET /activities/{id}/participants`; `POST /activities/{id}/participants/confirm|absent`. |
| **Gamification (`GamificationController`, `/api/gamification`)** | 3 | `GET /summary` (Streaks + 3 Quests tuần); `POST /quests/{questCode}/claim` (nhận +0.5 TC idempotent); `GET /leaderboard?period=...&type=...`. |
| **Rating & Badge (`RatingController`, `/api/ratings`)** | 6 | `POST ""` (đánh giá 4 tiêu chí + cập nhật uy tín + trao huy hiệu + bắn `NEW_RATING` SSE); `GET /appointment/{id}`, `/received/{userId}`, `/given/{userId}`, `/badges/all`, `/badges/{userId}`. |
| **Notification (`NotificationController`, `/api/notifications`)** | 7 | `GET ""` (danh sách), `GET /unread-count`, `GET /stream` (**SSE** `text/event-stream`), `PUT /{id}/read`, `PUT /read-all`, `POST /push-token`, `DELETE /push-token`. |
| **Report (`ReportController`, `/api/report`)** | 5 | `POST ""`, `GET /my`, `GET /my/{reportId}`, `GET /admin` (`ROLE_ADMIN`), `PATCH /admin/{reportId}/status` (`ROLE_ADMIN`). |

#### 8. Cụm Quản trị Admin (`BE/src/main/java/com/hourlink/admin/controller/` — Toàn bộ yêu cầu `ROLE_ADMIN`, 11 Controllers / 61 endpoints)

| Controller | Base Path | Endpoints chính |
|---|---|---|
| `AdminDashboardController` | `/api/admin/dashboard` | `GET /stats`, `/user-growth`, `/appointment-stats`, `/top-skills` |
| `AdminUserController` | `/api/admin/users` | `GET ""`, `/{id}`; `POST ""`, `/upload-avatar`, `/{id}/actions`, `/{id}/reset-password`; `PUT /{id}`, `/{id}/notes` |
| `AdminSkillController` | `/api/admin/skills` | `GET ""`, `/{id}`, `/categories`; `POST ""`, `/{id}/actions`, `/categories`, `/{id}/attachments`; `PUT /{id}`, `/categories/{id}`; `DELETE /categories/{id}`, `/attachments/{attachmentId}` |
| `AdminHelpRequestController` | `/api/admin/help-requests` | `GET ""`, `/{id}`; `POST ""`, `/{id}/actions`; `PUT /{id}` |
| `AdminAppointmentController` | `/api/admin/appointments` | `GET ""`, `/stats`, `/{id}`, `/{id}/confirmation-log`; `POST /{id}/resolve-dispute` (**Phân xử Escrow nguyên tử**) |
| `AdminAssignmentController` | `/api/admin/assignments` | `GET /overview`, `""`, `/{id}` |
| `AdminCommunityController` | `/api/admin/community` | `GET ""`, `/stats`, `/{id}`, `/{id}/participants`; `POST /{id}/close`, `/{id}/cancel` |
| `AdminReportController` | `/api/admin/reports` | `GET ""` (gộp `report` + `chat_report`), `/stats`, `/{id}`; `PATCH /{id}/status` |
| `AdminWalletController` | `/api/admin/wallet` | `GET /overview`, `/wallets`, `/wallets/{userId}`, `/transactions`, `/anomalies`; `POST /wallets/{userId}/initialize`, `/adjust` |
| `AdminAuditController` | `/api/admin/audit-logs` | `GET ""`, `/stats` |
| `AdminBroadcastController` | `/api/admin/broadcasts` | `GET /overview`, `""`; `POST ""` (**Lưu DB + đẩy SSE realtime + Expo Push**) |

### 5.2. Phân tích chi tiết các nhóm API trọng yếu

1. **`POST /api/appointment/{id}/confirm-completion` & `POST /api/admin/appointments/{id}/resolve-dispute`**
   - **Gọi từ:** `FE/src/screens/appointment/AppointmentDetailScreen.tsx` (`AppointmentApi.confirmCompletion`) và `ADMIN/src/pages/appointments/AppointmentsPage.tsx` (`appointmentsApi.resolveDispute`).
   - **Xử lý:** `AppointmentController` → `AppointmentService.confirmCompletion` (khi `hasIssue = false` gọi `WalletService.transferCredit` trong cùng `@Transactional`; khi `hasIssue = true` chuyển `DISPUTED` + tạo `Dispute(OPEN)` + giữ nguyên `held_amount`). Khi Admin phân xử: `AdminAppointmentController` → `AdminAppointmentService.resolveDispute` → `WalletService.resolveDisputeEscrow` khóa 2 ví theo thứ tự UUID (`findByUserIdForUpdate`), kiểm tra `idempotency_key` (`DISPUTE_REFUND/SPEND/PAYOUT:<disputeId>`), cập nhật `dispute` & `appointment`, ghi `AdminActionLog`, bắn thông báo `APPOINTMENT_DISPUTE_RESOLVED` qua SSE cho cả 2 bên.
   - **Validation & Lỗi:** Kiểm tra `refund + payout == heldAmount` (bằng `BigDecimal`), lỗi lặp trả `DISPUTE_ALREADY_RESOLVED`, lỗi quyền trả `403`.

2. **`GET /api/notifications/stream` & `POST /api/admin/broadcasts`**
   - **Gọi từ:** `FE/src/components/NotificationToast.tsx` → `subscribeNotificationStream` (`FE/src/api/notificationStream.ts`); Broadcast gọi từ `ADMIN/src/pages/broadcasts/BroadcastsPage.tsx`.
   - **Xử lý:** `NotificationController.streamNotifications` thiết lập `Cache-Control: no-cache`, `X-Accel-Buffering: no`, gọi `NotificationService.subscribeMyNotifications()` (không giữ transaction DB) → `NotificationStreamService.subscribe` (tối đa 5 `SseEmitter`/user, timeout 30 phút, heartbeat 25s). Khi phát sinh bất kỳ thông báo nào trong 30 loại (qua `NotificationService.createNotification` hoặc `AdminBroadcastService.sendBroadcast`), sau `TransactionSynchronization.afterCommit()` server đẩy JSON event `notification` kèm `unreadCount`.
   - **Lỗi:** `401` khi hết hạn JWT sẽ kích hoạt `NotificationApi.getUnreadCount()` để `axiosInstance` xoay vòng refresh token trước khi SSE nối lại; kết nối rớt mạng tự backoff `1.5s → 30s` và bật fallback poll `60s`.

3. **`POST /api/ai-chat/stream` & `GET /api/ai-matching/recommend/{helpRequestId}`**
   - **Gọi từ:** `FE/src/components/FloatingAiBubble.tsx` + `AiChatPanel.tsx` (`streamAiChat`), và `FE/src/screens/ai/AiSuggestScreen.tsx` (`GetAiSuggestionsUseCase`).
   - **Xử lý:** `AiChatController` đi qua `RateLimitingFilter` (15 req/phút/user) → `AiChatService` chạy trên Java 21 Virtual Thread, gọi `AiUserContextService` tổng hợp snapshot chỉ-đọc từ DB (ví, lịch hẹn sắp tới, bài tập, tiến độ) → stream Gemini (`streamGenerateContent?alt=sse`) → phát `event: token`, `event: actions`, `event: done`. Nếu lỗi Gemini → chuyển `ContextAwareFallback` vẫn giữ dữ liệu thật. Với AI Matching: `AimatchingService` lọc kỹ năng `VISIBLE`, gọi `ScheduleOverlapService` đối chiếu `user_availability_slot` trừ lịch hẹn bận, gửi sang `AI/main.py` (`POST /api/ai/recommend`) chấm điểm `0.6*semantic + 0.2*schedule + 0.2*reputation`.

---

## PHẦN VI. PHÂN TÍCH CHI TIẾT CÁC LUỒNG NGHIỆP VỤ

Mỗi luồng nghiệp vụ dưới đây được truy vết trực tiếp từ giao diện thực tế (`FE/` hoặc `ADMIN/`) đi qua các tầng đang tồn tại trong source code xuống MySQL và ngược lại.

---

### LUỒNG 1: Đăng ký, Đăng nhập JWT, Refresh Token Rotation & Quên mật khẩu OTP Email

**1. Mục đích chức năng**
Cho phép người dùng tạo tài khoản mới (tự động cấp ví **5.0 TC** khởi đầu), đăng nhập bảo mật bằng Email/Mật khẩu hoặc Firebase Social Login, duy trì phiên không gián đoạn qua Refresh Token Rotation và khôi phục mật khẩu bằng mã OTP 6 chữ số qua Email kèm thu hồi toàn bộ JWT cũ.

**2. Điều kiện thực hiện**
- Public endpoints (`/api/auth/**`), không yêu cầu JWT, nhưng bị giới hạn tần suất bởi `RateLimitingFilter` (**20 request / 60 giây / IP**).
- Đăng ký yêu cầu email/SĐT chưa tồn tại; đăng nhập yêu cầu tài khoản không bị khóa (`is_locked = false`) và không bị xóa (`is_deleted = false`).
- Quên mật khẩu yêu cầu cooldown gửi lại OTP **60 giây**, OTP sống **10 phút**, tối đa **5 lần nhập sai**, `resetToken` dùng 1 lần sống **15 phút**.

**3. Luồng hoạt động tổng quát**
- **Đăng nhập:** Nhập Email + Mật khẩu → BE kiểm tra BCrypt → trả cặp `token` (24h) + `refreshToken` (7 ngày) → FE lưu `secureStorage`, tải hồ sơ `/users/profile`, chuyển vào `/(tabs)/home`.
- **Quên mật khẩu:** Nhập Email → BE sinh OTP 6 số, hash BCrypt lưu `user_verification`, gửi Gmail `@Async` → người dùng nhập OTP ở `/(auth)/otp` → BE xác minh trả `resetToken` → nhập mật khẩu mới → BE cập nhật `password_hash` & `password_changed_at = now()`, đánh dấu `consumed_at`, tự điều hướng về `/(auth)/login`.

**4. Luồng xử lý kỹ thuật chi tiết**
`FE LoginScreen / ForgotPasswordScreen / OtpScreen` → Event Handler (`handleLogin` / `handleReset`) → `AuthApi` (`FE/src/api/auth.ts`) → Axios (`FE/src/api/axiosInstance.ts`) → `RateLimitingFilter` → `AuthController` (`POST /api/auth/*`) → `@Valid` DTO Validation → `AuthService` / `PasswordResetService` → `UserRepository`, `UserVerificationRepository`, `InvalidatedTokenRepository`, `WalletService.initWallet`, `EmailService` → MySQL (`users`, `user_role`, `wallet`, `wallet_transaction`, `user_verification`, `invalidated_token`) → `ApiResponse<AuthResponse>` → `useAuthStore` (`FE/src/store/authStore.ts`) → Expo Router redirect.

**5. Các file và đoạn code liên quan**
- `FE/src/screens/auth/LoginScreen.tsx`, `FE/src/screens/auth/RegisterScreen.tsx`, `FE/app/(auth)/forgot-password.tsx`, `FE/app/(auth)/otp.tsx`: giao diện và validate form phía client (`FE/src/utils/passwordResetValidation.ts`).
- `FE/src/api/axiosInstance.ts`: interceptor gắn `Authorization: Bearer`, hàng đợi `failedQueue` chống gọi trùng `/auth/refresh` khi nhiều request song song gặp `401`, lưu cả cặp `token` + `refreshToken` mới.
- `BE/src/main/java/com/hourlink/auth/controller/AuthController.java`: 9 endpoints `/auth/*`.
- `BE/src/main/java/com/hourlink/auth/service/AuthService.java`: `authenticate()`, `register()`, `socialLogin()`, `refreshToken()`, `logout()`, `isTokenRevokedByPasswordChange()`.
- `BE/src/main/java/com/hourlink/auth/service/PasswordResetService.java`: `requestPasswordReset()`, `verifyOtp()`, `resetPassword()`.
- `BE/src/main/java/com/hourlink/security/JwtFilter.java`: xác thực HS512, kiểm tra `isLocked`/`isDeleted` và `iat < passwordChangedAt`.

**6. Luồng dữ liệu**
- Đầu vào: `LoginRequest{email, password}` / `ForgotPasswordRequest{email}` / `ResetPasswordRequest{email, resetToken, newPassword}`.
- Xử lý: mật khẩu & OTP đều được băm một chiều bằng `BCryptPasswordEncoder(10)` (không lưu plaintext trong DB).
- Lưu DB: đăng ký ghi 4 bảng (`users`, `user_role`, `wallet`, `wallet_transaction[BONUS 5.0]`); xoay vòng refresh token ghi `jti` cũ vào `invalidated_token`; đổi/đặt lại mật khẩu cập nhật `users.password_changed_at`.
- Trả về: `AuthResponse{token, refreshToken, authenticated}` hoặc `VerifyOtpResponse{resetToken}`.

**7. Xử lý ngoại lệ**
- Email không tồn tại (`USER_NOT_FOUND`), sai mật khẩu (`WRONG_PASSWORD`), tài khoản bị khóa/xóa (`ACCOUNT_LOCKED`), spam quá 20 req/phút (`429 Too Many Requests` kèm header `Retry-After`), OTP hết hạn/sai quá 5 lần (`AppException` → `GlobalExceptionHandler` trả JSON chuẩn `{status, message}`).
- Khi refresh thất bại, `axiosInstance.ts` xóa sạch token và gọi `onUnauthorized()` (đã đăng ký tại `FE/app/_layout.tsx`) để logout về `/(auth)/login`.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor U as Người dùng (FE)
    participant AX as Axios Interceptor
    participant RL as RateLimitingFilter
    participant AC as AuthController
    participant PS as PasswordResetService
    participant DB as MySQL
    participant MAIL as EmailService (SMTP)

    U->>AC: POST /api/auth/forgot-password {email}
    Note over RL: Kiểm tra 20 req/60s theo IP
    AC->>PS: requestPasswordReset()
    PS->>DB: Kiểm tra cooldown 60s & lưu user_verification (BCrypt OTP)
    PS--)MAIL: @Async gửi email OTP 6 chữ số
    PS-->>U: 200 OK {cooldownSeconds: 60}
    U->>AC: POST /api/auth/verify-otp {email, otp}
    AC->>PS: verifyOtp() (tối đa 5 lần sai)
    PS->>DB: Lưu reset_token_hash & verified_at
    PS-->>U: 200 OK {resetToken}
    U->>AC: POST /api/auth/reset-password {email, resetToken, newPassword}
    AC->>PS: resetPassword()
    PS->>DB: Update users.password_hash + password_changed_at, mark consumed_at
    PS-->>U: 200 OK (JWT cũ trên thiết bị khác bị JwtFilter chặn ngay)
    Note over AX: Phiên thường gặp 401 -> POST /auth/refresh xoay cặp token mới
```

**9. Ví dụ thực tế**
Học viên Khoa quên mật khẩu → nhập `demo.khoa@hourlink.vn` → nhận mã 6 số `482910` qua email (DB chỉ lưu hash `$2a$10$...`) → xác minh OTP nhận `resetToken` → đặt mật khẩu mới `NewPass@2026`. Ngay lập tức phiên đăng nhập cũ ở trình duyệt khác gửi request tiếp theo bị `JwtFilter` phát hiện `iat < password_changed_at` và trả `401`, buộc đăng nhập lại bằng mật khẩu mới.

---

### LUỒNG 2: Đăng nhu cầu, AI Matching theo Lịch rảnh thật & Khám phá Bản đồ Mentor

**1. Mục đích chức năng**
Giúp học viên đăng yêu cầu cần hỗ trợ nhanh (tự gợi ý danh mục bằng AI), nhận danh sách Mentor khớp nhất theo ngữ nghĩa kỹ năng + lịch rảnh thật + uy tín, đồng thời khám phá Mentor trực quan theo khu vực địa lý trên Bản đồ 63 tỉnh/thành có làm mờ vị trí ~1km.

**2. Điều kiện thực hiện**
- Đã đăng nhập (`ROLE_USER`).
- Để AI Matching hoạt động đầy đủ: container `hourlink_ai` (`:8000`) đang chạy; nếu thiết bị đang offline khi đăng bài, FE rơi về `predictCategoryOnDevice` (`FE/src/ai/onDeviceAi.ts`).

**3. Luồng hoạt động tổng quát**
- **Đăng bài & Dự đoán danh mục:** Người dùng gõ mô tả ở tab Đăng bài (`/(tabs)/post`) → rời ô nhập (`onBlur`) → FE gọi `/ai-matching/predict-category` → tự điền danh mục, trình độ, hình thức gợi ý → bấm Đăng tạo bản ghi `help_request`.
- **AI Gợi ý Mentor:** Mở `Yêu cầu của tôi → AI Gợi ý` → BE tổng hợp các Mentor `VISIBLE`, tính trùng lịch từ `user_availability_slot` (trừ lịch hẹn đã kín) rồi gửi sang Python AI chấm điểm `60% Semantic + 20% Schedule + 20% Reputation` → hiển thị % khớp kèm chip khung giờ trùng.
- **Khám phá & Bản đồ:** Ở tab Khám phá (`/(tabs)/explore`), người dùng mở Modal Bộ lọc nâng cao (Danh mục, Hình thức, Rảnh theo Thứ `1..7`, Khu vực, Sắp xếp) và chuyển qua chế độ **Bản đồ** xem từng ghim Mentor (1 ghim = 1 Mentor, viền màu danh mục, chấm xanh nếu có lịch tuần).

**4. Luồng xử lý kỹ thuật chi tiết**
`FE/app/(tabs)/explore.tsx` & `FE/src/screens/ai/AiSuggestScreen.tsx` → `SkillApi.searchSkills` / `GetAiSuggestionsUseCase` (`FE/src/di/container.ts`) → `SkillController` / `AimatchingController` → `SkillService` / `AimatchingService` + `ScheduleOverlapService` → `SkillRepository`, `HelpRequestRepository`, `UserAvailabilitySlotRepository`, `AppointmentRepository` → HTTP REST tới `AI/main.py` (`hybrid_classifier.py`, `schedule_scoring.py`) → trả JSON → FE render `ExploreRegionMap.web.tsx` (Leaflet OSM) / `ExploreRegionMap.tsx` (Native Maps) hoặc thẻ gợi ý kèm chip khung giờ.

**5. Các file và đoạn code liên quan**
- `FE/app/(tabs)/explore.tsx`, `FE/src/utils/regionalMap.ts` (tọa độ 63 tỉnh/thành, thuật toán làm mờ *golden-angle* ~1km, gom nhóm `mentorPins`), `FE/src/components/ExploreRegionMap.web.tsx` & `ExploreRegionMap.tsx`.
- `FE/src/screens/ai/AiSuggestScreen.tsx`, `FE/src/domain/usecases/aimatching/GetAiSuggestionsUseCase.ts`, `FE/src/data/repositories/AiMatchingRepositoryImpl.ts`.
- `BE/src/main/java/com/hourlink/aimatching/service/AimatchingService.java`, `ScheduleOverlapService.java`, `BE/src/main/java/com/hourlink/skill/service/SkillService.java`.
- `AI/main.py`, `AI/hybrid_classifier.py`, `AI/schedule_scoring.py`.

**6. Luồng dữ liệu**
- Đầu vào: `helpRequestId` (hoặc bộ lọc `keyword, categoryId, format, region, availableDayOfWeek`).
- Xử lý: `ScheduleOverlapService.evaluateForHelpers()` đọc `user_availability_slot` của học viên và từng Mentor, loại bỏ khung giờ trùng với `appointment` đang hoạt động, tính `schedule_overlap_ratio` và danh sách `matched_time_slots`. Python AI mã hóa mô tả bằng `paraphrase-multilingual-MiniLM-L12-v2`, tính cosine similarity rồi phối hợp trọng số `0.60 / 0.20 / 0.20`.
- Trả về: `List<AiRecommendationResponse>` gồm `matchPercentage`, `reasons[]`, `matchedTimeSlots[]`, `skill`, `helper`.

**7. Xử lý ngoại lệ**
- Nếu Python AI tắt: `AimatchingService` ghi log lỗi và ném thông báo rõ ràng; khi đăng bài trên FE (`post.tsx`) nếu gọi AI lỗi sẽ giữ nguyên form để người dùng chọn danh mục thủ công (không chặn đăng bài).
- Trên `ExploreRegionMap.web.tsx`, dùng tile OpenStreetMap miễn phí không cần API key và gọi `map.invalidateSize(false)` trước `fitBounds` để tránh bản đồ bị lệch khung khi chuyển tab.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor L as Học viên (FE)
    participant MC as AimatchingController
    participant MS as AimatchingService
    participant SO as ScheduleOverlapService
    participant DB as MySQL
    participant PY as Python FastAPI (:8000)

    L->>MC: GET /api/ai-matching/recommend/{helpRequestId}
    MC->>MS: recommendHelpers(helpRequestId)
    MS->>DB: Lấy HelpRequest & danh sách Skill VISIBLE (khác requester)
    MS->>SO: evaluateForHelpers(requesterId, desiredTime, duration, helperIds)
    SO->>DB: Đọc user_availability_slot & appointment đang bận
    SO-->>MS: Map<userId, overlapRatio + matchedTimeSlots>
    MS->>PY: POST /api/ai/recommend {description, desired_time, helpers[]}
    PY->>PY: MiniLM cosine similarity (60%) + schedule (20%) + reputation (20%)
    PY-->>MS: recommendations[] (match_percentage, reasons)
    MS-->>L: 200 OK ApiResponse<List<AiRecommendationResponse>>
```

**9. Ví dụ thực tế**
Khoa đăng nhu cầu *"Muốn luyện Spring Boot Security và viết JUnit Test vào tối Thứ 3 hoặc sáng Thứ 7"*. `ScheduleOverlapService` thấy Mentor Trần Bảo Ngọc có lịch rảnh `Thứ 3 19:00–21:00` & `Thứ 7 09:00–11:00` không trùng buổi hẹn nào, Python AI chấm ngữ nghĩa kỹ năng Spring Boot đạt 92%, tổng điểm khớp **91%** kèm chip `T3 19:00–21:00` để Khoa bấm **Mời học** ngay.

---

### LUỒNG 3: Gửi lời mời → Đặt lịch hẹn (Chống trùng giờ) → Tạm giữ Time Credit Escrow (`HOLD`)

**1. Mục đích chức năng**
Chuyển đổi từ nhu cầu/kỹ năng thành một lịch hẹn học tập chính thức giữa Mentor (`provider`) và Học viên (`receiver`), đảm bảo không trùng khung giờ của cả 2 bên và khóa trước Time Credit vào Escrow để bảo vệ công sức người dạy.

**2. Điều kiện thực hiện**
- Hai người không chặn nhau (`user_block`), kỹ năng tồn tại và hiển thị.
- Khi xác nhận (`CONFIRM`): ví của Học viên (`receiver`) phải có `balance >= time_credit_amount` (tính theo thời lượng: 60 phút = 1.0 TC, 90 phút = 1.5 TC).
- Khung giờ đặt lịch không được chồng lấn bất kỳ lịch hẹn `CONFIRMED`/`UPCOMING`/`IN_PROGRESS` nào của cả `provider` lẫn `receiver`.

**3. Luồng hoạt động tổng quát**
Học viên gửi lời mời (`POST /invitation`) → Mentor chấp nhận (`PUT /invitation/{id}/respond`) → một bên tạo lịch hẹn (`POST /appointment`, hệ thống tự kiểm tra trùng giờ) ở trạng thái `PENDING` → bên kia bấm **Xác nhận (`CONFIRM`)** → BE khóa dòng ví học viên, chuyển TC từ `balance` sang `held_amount` (`HOLD`), đổi trạng thái thành `CONFIRMED` và gửi thông báo SSE cho đối tác.

**4. Luồng xử lý kỹ thuật chi tiết**
`FE/app/profile/send-invitation.tsx` & `FE/app/profile/invitations.tsx` & `FE/src/screens/appointment/AppointmentDetailScreen.tsx` → `InvitationApi` / `AppointmentApi` → `InvitationController` / `AppointmentController` → `InvitationService` / `AppointmentService` → `UserAvailabilityService` (kiểm tra trùng lịch) + `WalletService.holdCredit` (`WalletRepository.findByUserIdForUpdate`) → MySQL (`invitation`, `appointment`, `wallet`, `wallet_transaction`, `notification`) → `NotificationService` đẩy SSE `afterCommit`.

**5. Các file và đoạn code liên quan**
- `FE/app/profile/send-invitation.tsx`, `FE/app/profile/invitations.tsx`, `FE/src/screens/appointment/AppointmentDetailScreen.tsx`, `FE/src/components/FollowUpBookingModal.tsx`.
- `BE/src/main/java/com/hourlink/invitation/service/InvitationService.java`.
- `BE/src/main/java/com/hourlink/appointment/service/AppointmentService.java` (`createAppointment`, `createFollowUpAppointment`, `respondAppointment`, `processAppointmentLifecycle`).
- `BE/src/main/java/com/hourlink/user/service/UserAvailabilityService.java` (`getUserAvailabilityForDate`).
- `BE/src/main/java/com/hourlink/wallet/service/WalletService.java` (`holdCredit`, `releaseCredit`).

**6. Luồng dữ liệu**
- Tạo lịch hẹn: lưu `appointment(status=PENDING, time_credit_amount=duration/60.0)`.
- Khi `CONFIRM` (trong cùng `@Transactional`):
  - `SELECT ... FOR UPDATE` trên `wallet` của `receiver`.
  - `wallet.balance -= amount`, `wallet.held_amount += amount`.
  - Insert `wallet_transaction(type=HOLD, amount, balance_after, appointment_id)`.
  - Update `appointment.status = CONFIRMED` (scheduler 60s sẽ tự chuyển `UPCOMING` khi sắp đến giờ).
- Nếu hủy lịch sau khi đã `CONFIRMED`: `WalletService.releaseCredit` đảo ngược `held_amount -= amount`, `balance += amount`, ghi `wallet_transaction(type=RELEASE)`.

**7. Xử lý ngoại lệ**
- Trùng giờ với lịch hẹn khác của Mentor hoặc Học viên → trả `400` kèm thông báo khung giờ xung đột.
- Không đủ TC (`wallet.balance < amount`) → ném `AppException(ErrorCode.INSUFFICIENT_CREDIT)` và rollback toàn bộ transaction (lịch hẹn vẫn giữ `PENDING`, không trừ ví).
- Đang bị chặn giữa 2 người → từ chối tạo lời mời/lịch hẹn.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor P as Mentor (Provider)
    actor R as Học viên (Receiver)
    participant AC as AppointmentController
    participant AS as AppointmentService
    participant WS as WalletService
    participant DB as MySQL
    participant NS as NotificationService (SSE)

    R->>AC: POST /api/appointment {invitationId, date, startTime, endTime}
    AC->>AS: createAppointment()
    AS->>DB: Kiểm tra trùng lịch cả provider & receiver
    AS->>DB: INSERT appointment (status=PENDING)
    AS->>NS: createNotification(APPOINTMENT_CREATED)
    AS-->>R: 201 Created
    P->>AC: PUT /api/appointment/{id}/respond {action: CONFIRM}
    AC->>AS: respondAppointment() [@Transactional]
    AS->>DB: Kiểm tra lại xung đột khung giờ
    AS->>WS: holdCredit(receiver, amount, appointment)
    WS->>DB: SELECT wallet FOR UPDATE (Pessimistic Lock)
    WS->>DB: balance -= amount, held_amount += amount + INSERT tx(HOLD)
    AS->>DB: UPDATE appointment SET status=CONFIRMED
    AS->>NS: createNotification(APPOINTMENT_CONFIRMED) [afterCommit SSE]
    AS-->>P: 200 OK (CONFIRMED)
```

**9. Ví dụ thực tế**
Khoa (`balance = 4.0 TC`) đặt buổi học 90 phút (`1.5 TC`) với Bảo Ngọc vào Thứ 7 `09:00–10:30`. Khi Bảo Ngọc bấm **Xác nhận**, ví Khoa lập tức trở thành `balance = 2.5 TC, held_amount = 1.5 TC`, có dòng giao dịch `HOLD 1.5 TC` và thông báo nổi bật ngay trên màn hình Khoa.

---

### LUỒNG 4: Check-in Buổi học (QR/OTP, Jitsi Meet, Lịch `.ics`) → Hoàn thành, Chuyển TC & Đánh giá

**1. Mục đích chức năng**
Xác minh hai bên thực sự tham gia buổi học (trực tiếp bằng QR hoặc trực tuyến bằng OTP + phòng Jitsi Meet 1-chạm), giải ngân Time Credit từ học viên sang mentor sau khi hoàn thành và cập nhật điểm uy tín, huy hiệu cũng như mở nút **Đặt tiếp buổi học 1-chạm (*Follow-up*)**.

**2. Điều kiện thực hiện**
- Lịch hẹn ở trạng thái `CONFIRMED` hoặc `UPCOMING` để check-in (`verifyCode`), và `IN_PROGRESS` để xác nhận hoàn thành (`confirmCompletion`).
- Chỉ `provider` hoặc `receiver` của lịch hẹn mới được thao tác; mỗi bên chỉ được đánh giá **1 lần** cho mỗi lịch hẹn `COMPLETED` (`uq_rating_appointment_reviewer`).

**3. Luồng hoạt động tổng quát**
- Trước buổi học: bấm **Thêm vào Lịch** (tải tệp `.ics` chuẩn RFC 5545 hoặc mở Google Calendar) hoặc bấm **Phòng học 1-chạm** (BE sinh link Jitsi `https://meet.jit.si/HourLink-...`).
- Bắt đầu buổi học: một bên tạo mã QR/OTP (`POST /appointment/{id}/generate-verification`), bên kia quét QR hoặc nhập OTP (`POST /appointment/{id}/verify-code`) → trạng thái chuyển `IN_PROGRESS`.
- Kết thúc buổi học: mở modal **Hoàn thành**, nhập thời lượng thực tế & nội dung đã học (`hasIssue = false`) → BE ghi `appointment_completion`, gọi `WalletService.transferCredit`, tăng `completed_sessions` của 2 bên, đổi trạng thái `COMPLETED`.
- Sau đó hai bên gửi **Đánh giá 4 tiêu chí** (`POST /ratings`) → BE cập nhật `reputation_score`, trao huy hiệu (`SESSION_1..50`, `TOP_RATED`) và bắn thông báo SSE `NEW_RATING`.

**4. Luồng xử lý kỹ thuật chi tiết**
`AppointmentDetailScreen.tsx` / `QrScanScreen.tsx` / `OtpInputScreen.tsx` / `RatingScreen.tsx` → `AppointmentApi` / `RatingApi` → `AppointmentController` / `RatingController` → `AppointmentService` + `WalletService.transferCredit` / `RatingService.submitRating` → `AppointmentRepository`, `AppointmentVerificationRepository`, `AppointmentCompletionRepository`, `WalletRepository (FOR UPDATE)`, `RatingRepository`, `UserBadgeRepository` → `NotificationService` (SSE) → FE cập nhật trạng thái, ví & hiển thị nút **Đặt tiếp buổi học**.

**5. Các file và đoạn code liên quan**
- `FE/src/screens/appointment/AppointmentDetailScreen.tsx`, `QrScanScreen.tsx`, `OtpInputScreen.tsx`, `FE/src/utils/calendarExport.ts`, `FE/src/utils/calendarActions.ts`, `FE/src/utils/meetingRoom.ts`.
- `FE/src/screens/rating/RatingScreen.tsx`, `BE/src/main/java/com/hourlink/rating/service/RatingService.java`.
- `BE/src/main/java/com/hourlink/appointment/service/AppointmentService.java` (`generateMeetingRoom`, `generateVerificationCode`, `verifyCode`, `confirmCompletion`).
- `BE/src/main/java/com/hourlink/wallet/service/WalletService.java` (`transferCredit`).

**6. Luồng dữ liệu**
- Check-in: lưu `appointment_verification(verified_at = now)` và `appointment.status = IN_PROGRESS`.
- Chuyển TC nguyên tử (`WalletService.transferCredit`):
  - Ví Học viên (`FOR UPDATE`): `held_amount -= amount`, `total_used += amount`, ghi `wallet_transaction(type=SPEND)`.
  - Ví Mentor (`FOR UPDATE`): `balance += amount`, `total_earned += amount`, ghi `wallet_transaction(type=EARN)`.
- Đánh giá: ghi `rating`, tính lại `AVG(overall_stars)` lưu vào `users.reputation_score`, kiểm tra mốc huy hiệu ghi `user_badge`, tạo `notification(NEW_RATING)`.

**7. Xử lý ngoại lệ**
- Mã QR/OTP sai hoặc hết hạn → `400` cho phép quét/nhập lại; trên Web không có HTTPS camera, `QrScanScreen.tsx` bắt lỗi qua `requestCameraPermissionSafe` và hướng dẫn nhập mã thủ công.
- Đánh giá trùng lần 2 → `ErrorCode.ALREADY_RATED`; đánh giá lịch hẹn chưa `COMPLETED` → `ErrorCode.APPOINTMENT_INVALID_STATUS`.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor U1 as Mentor / Học viên
    participant AC as AppointmentController
    participant AS as AppointmentService
    participant WS as WalletService
    participant RC as RatingController
    participant RS as RatingService
    participant DB as MySQL
    participant NS as NotificationService (SSE)

    U1->>AC: POST /api/appointment/{id}/verify-code {code}
    AC->>AS: verifyCode()
    AS->>DB: Kiểm tra code + UPDATE status = IN_PROGRESS
    AS-->>U1: 200 OK (IN_PROGRESS)
    U1->>AC: POST /api/appointment/{id}/confirm-completion {hasIssue: false, ...}
    AC->>AS: confirmCompletion() [@Transactional]
    AS->>DB: INSERT appointment_completion & UPDATE status = COMPLETED
    AS->>WS: transferCredit(appointment)
    WS->>DB: Receiver(held -= amt, used += amt, tx SPEND) & Provider(bal += amt, earned += amt, tx EARN)
    AS->>NS: createNotification(APPOINTMENT_COMPLETED) cho cả 2 bên
    AS-->>U1: 200 OK (COMPLETED)
    U1->>RC: POST /api/ratings {appointmentId, revieweeId, 4 scores, overallStars}
    RC->>RS: submitRating()
    RS->>DB: INSERT rating + update reputation_score + checkAndAwardBadges()
    RS->>NS: createNotification(NEW_RATING) -> SSE nổi màn hình reviewee
    RS-->>U1: 200 OK RatingResponse
```

**9. Ví dụ thực tế**
Sau buổi *"Spring Boot Security (90 phút = 1.5 TC)"* qua Jitsi Meet + check-in OTP `629418`, Khoa xác nhận hoàn thành: ví Khoa giảm `held_amount` 1.5 TC (`total_used +1.5`), ví Bảo Ngọc cộng `balance +1.5` (`total_earned +1.5`). Khoa đánh giá 5 sao → điểm uy tín Bảo Ngọc cập nhật `4.9`, Bảo Ngọc nhận ngay banner thông báo nổi *"Bạn nhận được đánh giá mới"* và Khoa có thể bấm **Đặt tiếp buổi học** để nối chuỗi `previous_appointment_id`.

---

### LUỒNG 5: Tranh chấp Buổi học (`DISPUTED`) & Admin Phân xử Escrow Nguyên tử

**1. Mục đích chức năng**
Xử lý trường hợp buổi học phát sinh sự cố (vắng mặt, không đúng chất lượng, thời lượng ngắn hơn thỏa thuận) bằng cách giữ nguyên TC trong Escrow và để Quản trị viên phân xử minh bạch theo 3 phương án (`REFUND_FULL`, `RELEASE_TO_PROVIDER`, `SPLIT_ESCROW`) mà không bao giờ làm lệch sổ cái ví.

**2. Điều kiện thực hiện**
- **Mở tranh chấp:** Người tham gia buổi hẹn đang `IN_PROGRESS` chọn `hasIssue = true` kèm mô tả lý do.
- **Phân xử:** Tài khoản đăng nhập `ADMIN/` có `ROLE_ADMIN`; lịch hẹn ở trạng thái `DISPUTED` và `dispute.status = OPEN`; tổng `refundAmount + payoutAmount` phải bằng đúng `appointment.timeCreditAmount` (kiểm tra bằng `BigDecimal`).

**3. Luồng hoạt động tổng quát**
Một bên xác nhận hoàn thành có bật **Có vấn đề/sự cố** → lịch hẹn chuyển `DISPUTED`, tạo bản ghi `dispute(status=OPEN)`, tiền TC vẫn nằm an toàn ở `held_amount` → Admin lọc tab `DISPUTED` trên `ADMIN/` Web → xem log xác nhận của 2 bên → chọn phương án phân xử (hoàn toàn bộ, trả mentor, hoặc chia đôi Escrow) + ghi chú → BE giải ngân nguyên tử, đóng tranh chấp, ghi Audit Log và bắn thông báo SSE `APPOINTMENT_DISPUTE_RESOLVED` cho cả 2 bên.

**4. Luồng xử lý kỹ thuật chi tiết**
- Mở tranh chấp: `AppointmentDetailScreen.tsx` → `POST /api/appointment/{id}/confirm-completion` (`hasIssue: true`) → `AppointmentService.confirmCompletion` → `DisputeRepository.save` + `NotificationService(APPOINTMENT_DISPUTED)`.
- Phân xử: `ADMIN/src/pages/appointments/AppointmentsPage.tsx` → `appointmentsApi.resolveDispute` → `AdminAppointmentController` (`@PreAuthorize("hasAuthority('ROLE_ADMIN')")`) → `AdminAppointmentService.resolveDispute` → `WalletService.resolveDisputeEscrow` → `DisputeRepository`, `AppointmentRepository`, `WalletRepository (FOR UPDATE theo thứ tự UUID)`, `WalletTransactionRepository (idempotency_key)` → `AdminAuditService.record` → `NotificationService(APPOINTMENT_DISPUTE_RESOLVED)` đẩy SSE.

**5. Các file và đoạn code liên quan**
- `ADMIN/src/pages/appointments/AppointmentsPage.tsx`, `ADMIN/src/api/appointments.ts`.
- `FE/src/screens/appointment/AppointmentDetailScreen.tsx`, `FE/src/utils/disputeFormat.ts`.
- `BE/src/main/java/com/hourlink/admin/controller/AdminAppointmentController.java`, `AdminAppointmentService.java`.
- `BE/src/main/java/com/hourlink/wallet/service/WalletService.java` (`resolveDisputeEscrow`).
- `BE/src/main/java/com/hourlink/appointment/entity/Dispute.java`, `BE/src/main/resources/db/migration/V6__dispute_resolution.sql`.

**6. Luồng dữ liệu**
- Ví dụ `SPLIT_ESCROW` trên buổi `1.5 TC` (`refund = 0.75`, `payout = 0.75`):
  - Kiểm tra chống chạy trùng bằng 3 khóa `DISPUTE_REFUND:<disputeId>`, `DISPUTE_SPEND:<disputeId>`, `DISPUTE_PAYOUT:<disputeId>`.
  - Khóa 2 ví theo thứ tự `UUID.compareTo` cố định để **triệt tiêu deadlock**.
  - Ví Học viên: `held_amount -= 1.5`, `balance += 0.75` (`tx RELEASE`), `total_used += 0.75` (`tx SPEND`). Kiểm tra bất biến: `(balance + 0.75) + (held - 1.5) = old - 0.75 = earned - (used + 0.75)` → **cân bằng tuyệt đối 0 lệch**.
  - Ví Mentor: `balance += 0.75`, `total_earned += 0.75` (`tx EARN`).
  - Cập nhật `dispute(status=RESOLVED, resolution_type, refund_amount, provider_payout_amount, resolved_by, resolved_at)` và `appointment.status = COMPLETED` (hoặc `CANCELLED` nếu `REFUND_FULL`).

**7. Xử lý ngoại lệ**
- Tổng `refund + payout != timeCreditAmount` → `400 INVALID_REQUEST`.
- Bấm phân xử lặp 2 lần (double-click hoặc request đồng thời) → bị chặn bởi `existsByIdempotencyKey` và unique constraint `uq_wallet_tx_idempotency`, trả `ErrorCode.DISPUTE_ALREADY_RESOLVED`.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor ADM as Quản trị viên (ADMIN Web)
    participant AAC as AdminAppointmentController
    participant AAS as AdminAppointmentService
    participant WS as WalletService
    participant DB as MySQL
    participant AUD as AdminAuditService
    participant NS as NotificationService (SSE)

    ADM->>AAC: POST /api/admin/appointments/{id}/resolve-dispute {SPLIT_ESCROW, 0.75, 0.75, note}
    AAC->>AAS: resolveDispute() [@Transactional]
    AAS->>DB: Kiểm tra appointment=DISPUTED & dispute=OPEN
    AAS->>WS: resolveDisputeEscrow(appt, disputeId, 0.75, 0.75)
    WS->>DB: Kiểm tra idempotency_key (chống giải ngân 2 lần)
    WS->>DB: SELECT 2 wallets FOR UPDATE theo thứ tự UUID (chống deadlock)
    WS->>DB: Ghi tx RELEASE(0.75), SPEND(0.75) cho receiver & EARN(0.75) cho provider
    AAS->>DB: UPDATE dispute=RESOLVED & appointment=COMPLETED
    AAS->>AUD: record(DISPUTE_RESOLVE) -> INSERT admin_action_log
    AAS->>NS: createNotification(APPOINTMENT_DISPUTE_RESOLVED) cho cả 2 bên [afterCommit SSE]
    AAS-->>ADM: 200 OK AdminAppointmentDetailResponse
```

**9. Ví dụ thực tế**
Buổi *"Lập kế hoạch Digital Marketing 30 ngày"* (`1.5 TC`) bị mở tranh chấp do Mentor dạy thiếu 45 phút. Admin chọn `SPLIT_ESCROW` hoàn `0.75 TC` cho học viên, trả `0.75 TC` cho mentor. Trang **Ví Time Credit → Đối soát** trên ADMIN Web vẫn báo **`0` ví lệch**, Nhật ký kiểm toán ghi vết rõ ràng và cả 2 người dùng nhận thông báo nổi ngay lập tức.

---

### LUỒNG 6: Quản lý Bài tập, AI Co-pilot, Learning Analytics & Offline-First SQLite

**1. Mục đích chức năng**
Cho phép Mentor giao bài tập có barem chấm điểm (8 mẫu sẵn hoặc dùng AI Co-pilot sinh đề), Học viên nộp bài kèm tệp đa phương tiện (≤ 50MB), Mentor dùng AI Co-pilot gợi ý chấm điểm & nhận xét, cả hai theo dõi biểu đồ tiến bộ học tập (*Learning Analytics*), đồng thời đọc được bài tập & ví ngay cả khi mất mạng nhờ **Offline-First SQLite**.

**2. Điều kiện thực hiện**
- Chỉ `mentor` của buổi hẹn được giao/sửa/xóa/chấm bài; thời hạn giao bài mới sau khi buổi hẹn `COMPLETED` mặc định trong **14 ngày** (`assignment.post-completion-assign-window-days: 14`).
- Học viên nộp bài phải thuộc lịch hẹn, còn lượt nộp (`max_attempts`) và còn hạn (hoặc `allow_late_submission = true`).
- Endpoint AI Co-pilot (`/assignments/ai/**`, `/assignments/.../ai-suggest-grade`) bị giới hạn **15 request / 60 giây / user** bởi `RateLimitingFilter`.

**3. Luồng hoạt động tổng quát**
- **Giao bài & AI sinh đề:** Mentor chọn buổi học → bấm **AI gợi ý đề bài & barem** (`POST /assignments/ai/generate`) hoặc chọn từ 8 mẫu barem → tùy chỉnh và bấm giao (`POST /assignments/appointment/{id}`) → học viên nhận thông báo SSE `ASSIGNMENT_ASSIGNED` + lịch nhắc cục bộ 24h & 2h trước hạn.
- **Nộp bài:** Học viên mở chi tiết bài tập → đính kèm ảnh/PDF/Word/ZIP/Video/Audio (upload lên Cloudinary qua `POST /assignments/appointment/{id}/attachments`) → nộp bài (`POST /assignments/{id}/submit`).
- **Chấm bài & AI Co-pilot:** Mentor bấm **AI gợi ý chấm điểm** (`POST .../ai-suggest-grade`) → AI phân tích bài làm theo từng tiêu chí barem → Mentor xem lại/chỉnh sửa rồi chốt điểm (`POST .../grade`, được phép sửa trong 24h) → học viên nhận thông báo `ASSIGNMENT_GRADED`.
- **Learning Analytics & Offline:** Màn `profile/learning-analytics` hiển thị chuỗi điểm tăng dần và tỷ lệ hoàn thành (`GET /assignments/my/analytics`). Khi mất mạng, `FE/src/offline/database.ts` tự nạp cache bài tập & chi tiết bài tập từ SQLite cục bộ.

**4. Luồng xử lý kỹ thuật chi tiết**
`FE/src/screens/assignment/{CreateAssignmentScreen,AssignmentsScreen,AssignmentDetailScreen}.tsx` & `LearningAnalyticsScreen.tsx` → `container.assignmentRepository` (`FE/src/data/repositories/AssignmentRepositoryImpl.ts`) + `FE/src/offline/database.ts` → `AssignmentController` → `AssignmentService` / `AssignmentAiService` → `AssignmentRepository`, `AssignmentCriterionRepository`, `AssignmentSubmissionRepository`, `SubmissionCriterionScoreRepository`, `CloudinaryService`, `NotificationService` → MySQL + Gemini API (có fallback) → FE cập nhật UI & lưu cache SQLite (`saveAssignmentsToLocal`, `saveAssignmentDetailToLocal`).

**5. Các file và đoạn code liên quan**
- `FE/src/screens/assignment/CreateAssignmentScreen.tsx`, `AssignmentsScreen.tsx`, `AssignmentDetailScreen.tsx`, `FE/src/components/assignment/AttachmentPickerSection.tsx`, `AttachmentPreviewModal.tsx` (xem ảnh/video/audio/PDF in-app).
- `FE/src/offline/database.ts` (`cached_assignments`, `cached_assignment_details`, `cached_wallet_summary`, `cached_wallet_transactions`, `offline_sync_queue`), `FE/src/offline/syncManager.ts`, `FE/src/offline/queuePolicy.ts`.
- `BE/src/main/java/com/hourlink/assignment/controller/AssignmentController.java`, `AssignmentService.java`, `AssignmentAiService.java`, `AssignmentReminderScheduler.java` (`@Scheduled` 5 phút/lần bắn `ASSIGNMENT_DUE_SOON` & `ASSIGNMENT_OVERDUE`).

**6. Luồng dữ liệu**
- Upload đính kèm: Web dùng `File`/`Blob`, Mobile dùng `{uri, name, type}` → `POST .../attachments` (multipart ≤ 55MB) → Cloudinary trả `{url, name, mimeType, fileSize}` → lưu dạng JSON trong `attachments_json`.
- Chấm bài: ghi `assignment_submission(score, passed, mentor_feedback, graded_at)` + `submission_criterion_score` từng tiêu chí + cập nhật `assignment(status = GRADED/NEEDS_REVISION, latest_score, graded_at)`.
- Offline: khi mạng có lại, `NetworkContext` gọi `syncManager.syncPendingActions()` xử lý tuần tự các bản ghi `PENDING` trong `offline_sync_queue`.

**7. Xử lý ngoại lệ**
- File vượt quá 10MB (ảnh/tài liệu) hoặc 50MB (video/audio) → FE kiểm tra trước bằng `validateAttachmentBeforeUpload` và BE chặn bằng `MaxUploadSizeExceededException`.
- Hết hạn nộp & không cho nộp trễ / hết lượt nộp → BE trả `400`; Mentor có thể gia hạn (`PATCH .../deadline`) hoặc cấp thêm 1 lượt (`PATCH .../grant-attempt`).
- Thiếu `GEMINI_API_KEY` → `AssignmentAiService` tự trả đề mẫu & nhận xét gợi ý fallback dựa trên barem thật.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor M as Mentor
    actor L as Học viên
    participant AC as AssignmentController
    participant AS as AssignmentService
    participant AI as AssignmentAiService (Gemini)
    participant DB as MySQL
    participant SQL as FE SQLite Cache

    M->>AC: POST /api/assignments/appointment/{aptId}
    AC->>AS: createAssignment()
    AS->>DB: INSERT assignment + assignment_criterion
    AS-->>L: SSE Notification (ASSIGNMENT_ASSIGNED)
    L->>AC: POST /api/assignments/{id}/submit {content, attachments}
    AC->>AS: submitAssignment()
    AS->>DB: INSERT assignment_submission + UPDATE status=SUBMITTED
    AS-->>M: SSE Notification (ASSIGNMENT_SUBMITTED)
    M->>AC: POST /api/assignments/{id}/submissions/{subId}/ai-suggest-grade
    AC->>AI: suggestGradeWithAi()
    AI-->>M: Gợi ý điểm từng tiêu chí + nhận xét nháp
    M->>AC: POST /api/assignments/{id}/submissions/{subId}/grade {scores, feedback}
    AC->>AS: gradeSubmission()
    AS->>DB: UPDATE submission + INSERT submission_criterion_score + UPDATE assignment
    AS-->>L: SSE Notification (ASSIGNMENT_GRADED)
    L->>SQL: Lưu cache offline detail & list để xem khi mất mạng
```

**9. Ví dụ thực tế**
Mentor Khoa giao bài *"Hoàn thiện Exception Handler & JUnit Test"* cho Bảo Ngọc kèm 3 tiêu chí barem (10 điểm). Bảo Ngọc nộp bài kèm file zip/ảnh kết quả test. Khoa bấm **AI gợi ý chấm điểm**, nhận đề xuất `8.8/10` kèm nhận xét theo từng tiêu chí, chỉnh lại `9.0/10` rồi bấm lưu → Bảo Ngọc nhận thông báo nổi ngay lập tức và biểu đồ Learning Analytics cập nhật chuỗi `7.5 → 8.5 → 9.0`.

---

### LUỒNG 7: Trò chuyện 1-1 Realtime Hybrid (MySQL + Firebase Firestore) & Chặn/Báo cáo

**1. Mục đích chức năng**
Cung cấp kênh nhắn tin 1-1 tức thì giữa hai bên (từ lời mời hỗ trợ hoặc từ hoạt động cộng đồng), hỗ trợ gửi văn bản, ảnh/tài liệu, vị trí, link phòng họp, đề xuất đổi lịch trực tiếp trong chat, thu hồi tin nhắn (≤ 10 phút), xóa phía tôi, chặn và báo cáo vi phạm.

**2. Điều kiện thực hiện**
- Đã đăng nhập và là thành viên (`user_one` hoặc `user_two`) của cuộc trò chuyện.
- Không nằm trong danh sách chặn hai chiều (`user_block`).

**3. Luồng hoạt động tổng quát**
Người dùng mở màn chat `FE/app/chat/[id].tsx` → FE lấy lịch sử tin nhắn từ REST MySQL (nguồn sự thật) đồng thời gọi `GET /chat/firebase-token` lấy Custom Token đăng nhập Firebase Client và mở listener `onSnapshot` trên Firestore → khi gửi tin nhắn, FE gọi `POST /chat/conversations/{id}/messages` → BE lưu vào MySQL trước (bảo đảm bằng chứng khi có tranh chấp), rồi **mirror bất đồng bộ/fail-soft** sang Firestore (`conversations/{id}/messages/{msgId}`) và bắn thông báo SSE `NEW_MESSAGE` cho người nhận.

**4. Luồng xử lý kỹ thuật chi tiết**
`FE/app/chat/[id].tsx` → `ChatApi` (`FE/src/api/chat.ts`) → `ChatController` → `ChatService` → `ConversationRepository`, `ChatMessageRepository`, `UserBlockRepository`, `CloudinaryService` (nếu gửi tệp) → `FirebaseService.mirrorMessage` (fail-soft) + `NotificationService.createNotification(NEW_MESSAGE)` → Firestore `onSnapshot` cập nhật tin nhắn tức thì trên thiết bị nhận (nếu Firebase không cấu hình, FE tự rơi về polling REST định kỳ).

**5. Các file và đoạn code liên quan**
- `FE/app/chat/index.tsx`, `FE/app/chat/[id].tsx`, `FE/src/lib/firebase.ts`, `FE/src/store/chatStore.ts`, `FE/src/utils/chatFormat.ts`, `FE/src/utils/chatNav.ts`.
- `BE/src/main/java/com/hourlink/chat/controller/ChatController.java`, `BE/src/main/java/com/hourlink/chat/service/ChatService.java`.
- `BE/src/main/java/com/hourlink/common/service/FirebaseService.java`, `BE/src/main/java/com/hourlink/config/FirebaseConfig.java`.

**6. Luồng dữ liệu**
- Gửi tin: lưu `chat_message` vào MySQL, cập nhật `conversation.last_message_preview`, `last_message_at` và tăng `unread_count` của người nhận; mirror bản sao lên Firestore.
- Thu hồi tin (`PUT /chat/messages/{id}/recall`): kiểm tra `sender == currentUser` và `Duration.between(createdAt, now) <= 10 phút` → set `is_recalled = true` trên MySQL & cập nhật lại bản ghi Firestore.
- Chặn (`POST /chat/block`): ghi `user_block(blocker_id, blocked_id)` chặn mọi tin nhắn và lời mời mới giữa 2 người.
- Báo cáo tin nhắn (`POST /chat/messages/{id}/report`): chụp cứng `message_snapshot` vào `chat_report` để kể cả người gửi có thu hồi sau đó, Admin vẫn xem được bằng chứng trong `AdminReportController`.

**7. Xử lý ngoại lệ**
- Mất cấu hình/lỗi Firebase: `FirebaseService` thiết kế **fail-soft** (chỉ `log.warn`, không ném exception); `FE/app/chat/[id].tsx` tự động chạy polling REST làm dự phòng nên chat không bao giờ chết.
- Thu hồi quá 10 phút hoặc gửi tin khi bị chặn → BE trả `400`/`403` hiển thị thông báo rõ cho người dùng.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor S as Người gửi (FE A)
    actor R as Người nhận (FE B)
    participant CC as ChatController
    participant CS as ChatService
    participant DB as MySQL (Ground Truth)
    participant FS as Firebase Firestore
    participant NS as NotificationService (SSE)

    R->>FS: onSnapshot(conversations/{convId}/messages)
    S->>CC: POST /api/chat/conversations/{convId}/messages {content}
    CC->>CS: sendMessage()
    CS->>DB: Kiểm tra membership & user_block
    CS->>DB: INSERT chat_message + UPDATE conversation unread_count
    CS--)FS: FirebaseService.mirrorMessage() (fail-soft)
    FS-->>R: Đẩy tin nhắn realtime vào màn chat đang mở
    CS->>NS: createNotification(NEW_MESSAGE) [afterCommit SSE]
    NS-->>R: Hiện banner nổi nếu FE B không ở màn chat
    CS-->>S: 200 OK ChatMessageResponse
```

**9. Ví dụ thực tế**
Khoa gửi link phòng học Jitsi và đề xuất đổi giờ trong cuộc trò chuyện với Bảo Ngọc. MySQL ghi bản ghi `chat_message(message_type=RESCHEDULE)`, Firestore đẩy lên màn hình Bảo Ngọc sau < 200ms, đồng thời nếu Bảo Ngọc đang xem tab Khám phá, banner nổi `NotificationToast` hiện lên với ảnh đại diện Khoa và nút chạm nhảy thẳng vào `/chat/{conversationId}`.

---

### LUỒNG 8: Trợ lý AI Cá nhân hóa Bong bóng nổi Đọc Dữ liệu thật (SSE Streaming + Action Cards)

**1. Mục đích chức năng**
Cung cấp Trợ lý AI dạng bong bóng nổi kéo thả kiểu Messenger (`FloatingAiBubble`) hoạt động trên mọi màn hình sau khi đăng nhập (và bản toàn màn hình tại `/profile/ai-assistant`), trả lời streaming dựa trên **dữ liệu thật trong MySQL của chính người dùng** kèm **Action Cards** bấm mở thẳng màn đích.

**2. Điều kiện thực hiện**
- Đã đăng nhập (JWT hợp lệ); bị giới hạn **15 request / 60 giây / user** bởi `RateLimitingFilter`.
- Hoạt động ở 2 chế độ: có `GEMINI_API_KEY` (gọi Google Gemini SSE) hoặc chưa có/lỗi key (tự chuyển `ContextAwareFallback` vẫn đọc dữ liệu thật và trả Action Cards).

**3. Luồng hoạt động tổng quát**
Người dùng kéo/bấm bong bóng AI → nhập câu hỏi tự do hoặc chọn gợi ý nhanh → FE mở luồng SSE `POST /api/ai-chat/stream` bằng `expo/fetch` → BE khởi chạy trên Java 21 Virtual Thread, đọc snapshot chỉ-đọc từ MySQL (`AiUserContextService`), ghép vào System Prompt gửi Gemini → stream từng đoạn chữ (`event: token`) lên UI theo thời gian thực → cuối cùng gửi `event: actions` (danh sách Action Cards) và `event: done` → người dùng bấm vào Action Card sẽ thu gọn bong bóng và điều hướng thẳng tới màn Ví / Lịch hẹn / Bài tập / Hồ sơ Mentor.

**4. Luồng xử lý kỹ thuật chi tiết**
`FE/src/components/FloatingAiBubble.tsx` + `AiChatPanel.tsx` → `streamAiChat` (`FE/src/api/aichat.ts` dùng `expo/fetch` + `parseSseChunk` tại `FE/src/api/sse.ts`) → `RateLimitingFilter` → `AiChatController` (`POST /api/ai-chat/stream`) → `AiChatService` (Virtual Thread) → `AiUserContextService` (đọc `WalletRepository`, `AppointmentRepository`, `AssignmentRepository`, `SkillRepository`, `UserRepository`) → `HttpClient` gọi Gemini SSE (`streamGenerateContent?alt=sse`) hoặc `ContextAwareFallback` → `SseEmitter` đẩy `token`, `actions`, `done` → FE hiển thị live markdown sạch & Action Cards.

**5. Các file và đoạn code liên quan**
- `FE/src/components/FloatingAiBubble.tsx` (bong bóng kéo thả `PanResponder` + hít mép trái/phải + khung chat nổi độc lập), `FE/src/components/AiChatPanel.tsx`, `FE/app/profile/ai-assistant.tsx`.
- `FE/src/api/aichat.ts`, `FE/src/api/sse.ts`, `FE/src/utils/aiConcierge.ts`.
- `BE/src/main/java/com/hourlink/aichat/controller/AiChatController.java`, `AiChatService.java`, `AiUserContextService.java`, `ContextAwareFallback.java`, `dto/AiActionCard.java`.

**6. Luồng dữ liệu**
- Đầu vào: `ChatStreamRequest{messages: [{role, content}, ...]}` (kèm lịch sử hội thoại để hiểu câu hỏi nối tiếp).
- Ngữ cảnh thật (`AiUserContextSnapshot`): tên user, số dư ví (`balance`, `heldAmount`, `totalEarned`, `totalUsed`), lịch hẹn sắp tới, bài tập sắp đến hạn/chờ chấm, top mentor gợi ý.
- Luồng SSE trả về:
  - `event: token` → JSON văn bản từng chunk.
  - `event: actions` → mảng `AiActionCard` (chỉ gắn khi câu hỏi thực sự liên quan nghiệp vụ, không hiện card thừa cho câu chào xã giao).
  - `event: done` → kết thúc stream.

**7. Xử lý ngoại lệ**
- Hết quota/lỗi mạng/thiếu `GEMINI_API_KEY` trước token đầu tiên: `AiChatService` tự chuyển `ContextAwareFallback` trả lời ngay dữ liệu thật + Action Cards (không bao giờ lỗi trắng màn hình khi demo).
- Người dùng đăng xuất hoặc đóng panel giữa chừng: `AbortController.abort()` hủy luồng SSE và xóa lịch sử bong bóng để bảo mật giữa các tài khoản.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor U as Người dùng (FloatingAiBubble)
    participant API as FE aichat.ts (expo/fetch SSE)
    participant RL as RateLimitingFilter
    participant AC as AiChatController
    participant AS as AiChatService (Virtual Thread)
    participant CTX as AiUserContextService + MySQL
    participant GEM as Google Gemini API

    U->>API: Gửi câu hỏi "Ví tôi còn bao nhiêu TC?"
    API->>AC: POST /api/ai-chat/stream (Bearer JWT)
    Note over RL: Giới hạn 15 req/60s/user
    AC->>AS: stream(request, email) -> trả SseEmitter (120s)
    AS->>CTX: buildSnapshot(email) [Read-Only MySQL]
    CTX-->>AS: AiUserContextSnapshot (balance, held, appts, assignments)
    AS->>GEM: POST streamGenerateContent?alt=sse (System Prompt + Snapshot)
    loop Streaming chunks
        GEM-->>AS: SSE chunk text
        AS-->>API: event: token -> cập nhật bong bóng realtime
    end
    AS-->>API: event: actions (ActionCard: Mở Ví Time Credit)
    AS-->>API: event: done
```

**9. Ví dụ thực tế**
Khoa mở bong bóng AI nổi khi đang ở tab Khám phá và hỏi *"Lịch học và bài tập sắp tới của tôi?"*. Trợ lý đọc trực tiếp DB trả về 2 buổi `UPCOMING` và 2 bài tập sắp đến hạn của Khoa dưới dạng streaming kèm 2 thẻ Action Card **Xem Lịch hẹn** & **Mở Bài tập** để bấm nhảy trang 1 chạm.

---

### LUỒNG 9: Hoạt động Cộng đồng (On-Device AI Minh chứng) & Gamification (Streaks, Quests, Leaderboard)

**1. Mục đích chức năng**
Khuyến khích đóng góp cộng đồng (Tổ chức tạo sự kiện tình nguyện, Cá nhân tham gia & nộp minh chứng nhận `BONUS` TC) và duy trì động lực học tập bền vững qua Chuỗi tuần (*Streaks*), 3 Nhiệm vụ Tuần thưởng `+0.5 TC` (*Quests*) và Bảng Vinh danh Cộng đồng (*Leaderboard*).

**2. Điều kiện thực hiện**
- Tạo/quản lý/duyệt hoạt động cộng đồng: yêu cầu tài khoản `ROLE_ORGANIZATION` hoặc `ROLE_ADMIN`.
- Gửi ảnh minh chứng: người đăng ký ở trạng thái `REGISTERED`/`CONFIRMED` và hoạt động đã kết thúc (`endTime <= now`); tối đa 5 ảnh, mỗi ảnh ≤ 5MB.
- Nhận thưởng nhiệm vụ tuần (`POST /gamification/quests/{questCode}/claim`): tiến độ đạt 100% trong tuần ISO hiện tại (`period_key`, VD `2026-W52`) và chưa nhận trong tuần đó (`uq_user_quest_claim_period`).

**3. Luồng hoạt động tổng quát**
- **Cộng đồng:** Tổ chức tạo hoạt động (`POST /community/activities`) → hệ thống bắn `COMMUNITY_NEW_ACTIVITY` tới người đang theo dõi → Cá nhân đăng ký → sau khi hoạt động kết thúc, Cá nhân chọn ảnh tại `FE/app/community/evidence/[id].tsx` → **On-Device AI** (`analyzeEvidenceImageOnDevice`) chấm điểm chất lượng ảnh & gợi ý ghi chú ngay tại thiết bị → gửi lên Cloudinary → Tổ chức xem ảnh & bấm Xác nhận (`POST .../participants/confirm`) → BE cộng `BONUS` TC vào ví cá nhân và bắn SSE `COMMUNITY_CREDIT_AWARDED`.
- **Gamification:** Home cá nhân gọi `GET /gamification/summary` tính chuỗi tuần & tiến độ 3 nhiệm vụ trực tiếp từ dữ liệu thật (`appointment`, `assignment_submission`, `activity_participant`) → khi đủ điều kiện, người dùng bấm **Nhận +0.5 TC** → BE ghi `user_quest_claim` và cộng `BONUS` TC qua `WalletService.addQuestBonusCredit` kèm `idempotency_key`.

**4. Luồng xử lý kỹ thuật chi tiết**
- Cộng đồng: `FE/app/community/{create,mine,[id],evidence/[id],manage/[id]}.tsx` + `FE/src/ai/onDeviceAi.ts` → `CommunityApi` → `CommunityController` → `CommunityService` + `CommunityLifecycleService` (`@Scheduled` 60s) → `CommunityActivityRepository`, `ActivityParticipantRepository`, `ActivityEvidenceRepository`, `CloudinaryService`, `WalletService`, `NotificationService`.
- Gamification: `FE/src/components/GamificationHomeCard.tsx` & `FE/src/screens/gamification/LeaderboardScreen.tsx` → `GamificationApi` → `GamificationController` → `GamificationService` → `UserQuestClaimRepository`, `WalletService.addQuestBonusCredit` → MySQL.

**5. Các file và đoạn code liên quan**
- `FE/app/community/evidence/[id].tsx`, `FE/src/ai/onDeviceAi.ts` (`analyzeEvidenceImageOnDevice`, `predictCategoryOnDevice`).
- `FE/src/components/GamificationHomeCard.tsx`, `FE/src/screens/gamification/LeaderboardScreen.tsx`, `FE/src/utils/gamification.ts`.
- `BE/src/main/java/com/hourlink/community/service/CommunityService.java`, `CommunityLifecycleService.java`.
- `BE/src/main/java/com/hourlink/gamification/service/GamificationService.java`, `BE/src/main/resources/db/migration/V7__streaks_and_weekly_quests.sql`.

**6. Luồng dữ liệu**
- Cộng đồng: `activity_evidence` lưu URL Cloudinary; duyệt tham gia cập nhật `activity_participant(status=CONFIRMED, actual_hours, credit_awarded=true)` và ghi `wallet_transaction(type=BONUS)` cộng vào `wallet.balance` & `wallet.total_earned`.
- Nhiệm vụ tuần: lưu `user_quest_claim(user_id, quest_code, period_key, reward_tc=0.5)` và ghi `wallet_transaction(type=BONUS, idempotency_key='QUEST:<userId>:<questCode>:<periodKey>')` bảo đảm bất biến sổ cái ví.
- Leaderboard: truy vấn tổng hợp Top 10 Mentor / Học viên / Tình nguyện viên theo kỳ (Tuần/Tháng/Tất cả), **không trả PII** (ẩn email/SĐT).

**7. Xử lý ngoại lệ**
- Đăng ký khi đã đủ `max_participants` hoặc đã quá hạn → `400`.
- Bấm nhận thưởng nhiệm vụ 2 lần cùng tuần → bị chặn bởi kiểm tra `claimRepository` + ràng buộc `uq_user_quest_claim_period` + `uq_wallet_tx_idempotency`.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor U as Tình nguyện viên (FE)
    actor O as Tổ chức (FE Org)
    participant AI as On-Device AI (FE)
    participant CC as CommunityController
    participant CS as CommunityService
    participant GC as GamificationController
    participant GS as GamificationService
    participant WS as WalletService
    participant DB as MySQL

    U->>AI: Chọn ảnh minh chứng -> analyzeEvidenceImageOnDevice() (0ms offline)
    AI-->>U: Nhãn ảnh + Điểm chất lượng + Ghi chú gợi ý
    U->>CC: POST /api/community/activities/{id}/evidence (multipart)
    CC->>CS: submitEvidence() -> Cloudinary + INSERT activity_evidence
    O->>CC: POST /api/community/activities/{id}/participants/confirm
    CC->>CS: confirmParticipants() [@Transactional]
    CS->>WS: Cộng BONUS Time Credit vào ví tình nguyện viên
    CS->>DB: UPDATE participant=CONFIRMED + SSE COMMUNITY_CREDIT_AWARDED
    U->>GC: POST /api/gamification/quests/COMPLETE_SESSION/claim
    GC->>GS: claimQuest() [@Transactional]
    GS->>DB: INSERT user_quest_claim (uq_user_quest_claim_period)
    GS->>WS: addQuestBonusCredit(+0.5 TC, idempotency_key)
    GS-->>U: 200 OK {rewardTc: 0.5, newBalance}
```

**9. Ví dụ thực tế**
Khoa đạt chuỗi **4 tuần liên tiếp** và hoàn thành nhiệm vụ tuần *"Hoàn thành 1 buổi học"*. Khi bấm **Nhận +0.5 TC** trên thẻ Gamification ở Trang chủ, ví Khoa tăng thêm `+0.5 TC` (kèm dòng `BONUS` có `idempotency_key`), nút chuyển sang *"Đã nhận"*, bấm lại hoặc gửi request song song sẽ bị từ chối sạch mà không bao giờ cộng đúp tiền.

---

### LUỒNG 10: Thông báo Thời gian thực qua SSE (30/30 Loại, kể cả Admin Broadcast) & Banner Nổi Heads-Up

**1. Mục đích chức năng**
Đẩy mọi sự kiện nghiệp vụ (30/30 `NotificationType`: lời mời, lịch hẹn, tranh chấp, bài tập, chat, đánh giá mới, hoạt động cộng đồng, ví, và thông báo toàn hệ thống từ Admin) xuống màn hình người dùng theo thời gian thực **không cần tải lại trang**, hiển thị dạng banner nổi *heads-up* kèm âm báo/rung và đồng bộ ngay chấm đỏ chưa đọc.

**2. Điều kiện thực hiện**
- Người dùng đã đăng nhập (`FE` có JWT hợp lệ trong `secureStorage`).
- Với Admin Broadcast: tài khoản có `ROLE_ADMIN`.
- `SecurityConfig` cho phép `DispatcherType.ASYNC` (để Tomcat hoàn tất vòng đời `SseEmitter`) và cho phép các header `Authorization`, `Accept`, `Cache-Control`, `Last-Event-ID`.

**3. Luồng hoạt động tổng quát**
Ngay khi đăng nhập, `NotificationToast` mounted ở Root Layout mở kết nối SSE `GET /api/notifications/stream` → BE đăng ký `SseEmitter` trong `NotificationStreamService` (không giữ transaction DB) và gửi ngay event `connected` kèm `unreadCount` → màn `Thông báo` bật chấm xanh **`Trực tuyến`**. Bất cứ khi nào một thông báo phát sinh (qua `NotificationService.createNotification` hoặc `AdminBroadcastService.sendBroadcast`), **sau khi DB commit**, server đẩy JSON `event: notification` → FE đưa vào hàng đợi FIFO của `NotificationToast`, hiển thị banner nổi trượt xuống (qua `document.body` Portal cố định trên Web / SafeArea trên Mobile), phát âm báo nhẹ / rung nhẹ, chạy thanh đếm ngược 5.5s, bấm vào tự đánh dấu đã đọc và nhảy thẳng tới màn hình đích.

**4. Luồng xử lý kỹ thuật chi tiết**
- **Đăng ký luồng:** `FE/app/_layout.tsx` (`<NotificationToast />`) → `subscribeNotificationStream` (`FE/src/api/notificationStream.ts` dùng `expo/fetch`, `cache: 'no-store'`, `parseSseChunk`) → `JwtFilter` → `NotificationController.streamNotifications` → `NotificationService.subscribeMyNotifications` → `NotificationStreamService.subscribe`.
- **Phát sự kiện:** Bất kỳ Service nào (28 loại qua `NotificationService.createNotification`, `NEW_RATING` từ `RatingService`, `SYSTEM_BROADCAST` từ `AdminBroadcastService.sendBroadcast`) → lưu MySQL → `TransactionSynchronizationManager.afterCommit()` → `NotificationStreamService.pushNotification` (và `ExpoPushService.sendPushToUser`) → `NotificationToast` cập nhật `useNotificationStore.upsertNotification`, render qua `NotificationToastPortal(.web).tsx`, đồng thời bắn Web System Notification nếu tab đang ẩn.

**5. Các file và đoạn code liên quan**
- `BE/src/main/java/com/hourlink/notification/controller/NotificationController.java`, `NotificationService.java`, `NotificationStreamService.java`, `ExpoPushService.java`, `dto/response/NotificationStreamEvent.java`.
- `BE/src/main/java/com/hourlink/admin/service/AdminBroadcastService.java`, `BE/src/main/java/com/hourlink/rating/service/RatingService.java`, `BE/src/main/java/com/hourlink/config/SecurityConfig.java`.
- `FE/src/api/notificationStream.ts`, `FE/src/utils/notificationRealtime.ts`, `FE/src/utils/notificationNav.ts`, `FE/src/store/notificationStore.ts`.
- `FE/src/components/NotificationToast.tsx`, `NotificationToastPortal.tsx`, `NotificationToastPortal.web.tsx`, `FE/app/notifications.tsx`, `FE/src/screens/home/OrganizationHomeScreen.tsx`.

**6. Luồng dữ liệu**
- Event `connected`: `{"unreadCount": 3, "connectedAt": "..."}` → bật `realtimeConnected = true` & đồng bộ badge.
- Event `notification`: `{"notification": {id, type, title, body, actorName, actorAvatarUrl, referenceId, isRead, createdAt}, "unreadCount": 4}` → `upsertNotification` + lưu cache SQLite + đưa vào hàng đợi toast FIFO.
- Event `unread_count`: đồng bộ badge tức thì khi user đánh dấu đã đọc ở thiết bị khác.
- Event `heartbeat` (25 giây/lần): giữ kết nối không bị proxy/trình duyệt ngắt.

**7. Xử lý ngoại lệ**
- Mất mạng / restart BE: `NotificationStreamService` có `@PreDestroy` đóng sạch toàn bộ `SseEmitter`; FE tự giải phóng `reader.cancel()` trong `finally` (tránh cạn pool 6 kết nối/origin của Chrome), nối lại theo exponential backoff (`1.5s → 3s → 6s → ... → 30s`), bật fallback polling 60s chỉ khi mất kết nối và nối lại ngay khi `AppState` trở lại `active`.
- Hết hạn JWT (`http_401`): `NotificationToast` gọi `NotificationApi.getUnreadCount()` để `axiosInstance` tự xoay Refresh Token trước khi nối lại SSE.
- Nhiều thông báo đến dồn dập: hàng đợi FIFO (`enqueueToastItem`, tối đa 6) + bộ đếm sequence `animSeqRef` + kiểm tra `({ finished })` đảm bảo toast sau không bị animation đóng của toast trước xóa mất.

**8. Sơ đồ Sequence Diagram**

```mermaid
sequenceDiagram
    actor ADM as Admin (ADMIN Web)
    actor U as Người dùng (FE Web / Mobile)
    participant NC as NotificationController
    participant NSS as NotificationStreamService
    participant ABS as AdminBroadcastService
    participant DB as MySQL
    participant NT as FE NotificationToast (Portal)

    U->>NC: GET /api/notifications/stream (Bearer JWT)
    NC->>NSS: subscribe(userId, unreadCount) [No @Transactional]
    NSS-->>NT: event: connected {unreadCount}
    Note over NT: Bật chấm xanh "Trực tuyến"
    ADM->>ABS: POST /api/admin/broadcasts {title, body, INDIVIDUAL}
    ABS->>DB: INSERT admin_broadcast + saveAll(46 notifications)
    Note over ABS: Lọc chỉ user đang online (hasActiveSubscribers)
    ABS->>NSS: [afterCommit] pushNotification(userId, response, unreadCount)
    NSS-->>NT: event: notification {notification, unreadCount}
    NT->>NT: Cập nhật Zustand badge + FIFO queue + Portal fixed top-right + chime/vibrate
    U->>NT: Chạm vào banner nổi
    NT->>NC: PUT /api/notifications/{id}/read & router.push(target)
```

**9. Ví dụ thực tế**
Admin mở `ADMIN Web → Thông báo Toàn hệ thống`, chọn nhóm **Cá nhân (46 tài khoản)** và bấm Gửi *"Cập nhật hệ thống HourLink"*. Trong chưa đầy 1 giây, tab FE Web của Bảo lập tức trượt ra banner nổi ở góc trên phải màn hình (`position: fixed` nổi trên mọi modal) kèm nhãn **Hệ thống · Vừa xong**, âm báo nhẹ và chấm đỏ chuông tăng lên `+1`.

---

## PHẦN VII. CÁC CƠ CHẾ KỸ THUẬT QUAN TRỌNG

Toàn bộ các cơ chế dưới đây được phân tích trực tiếp từ code đang chạy trong dự án (không phải định nghĩa lý thuyết chung chung).

### 7.1. Authentication & Authorization (Stateless JWT + Refresh Rotation + Real-time Revocation)

- **Ký & xác thực JWT (`BE/src/main/java/com/hourlink/auth/service/AuthService.java`, `security/JwtFilter.java`):**
  - Dùng thư viện **Nimbus JOSE JWT (`9.37.3`)** với thuật toán **HS512 (`JWSAlgorithm.HS512`)** và khóa bí mật ≥ 64 bytes (`jwt.signerKey`).
  - Access Token (`type = "access"`, TTL `86400s` = 24h) và Refresh Token (`type = "refresh"`, TTL `604800s` = 7 ngày) đều mang mã định danh duy nhất `jti`.
  - **Refresh Token Rotation:** Mỗi lần gọi `POST /api/auth/refresh`, `jti` của refresh token cũ được lưu vào bảng `invalidated_token` và trả về cặp `token` + `refreshToken` hoàn toàn mới. Phía FE (`FE/src/api/axiosInstance.ts`) và ADMIN (`ADMIN/src/api/axiosInstance.ts`) dùng cờ `isRefreshing` + hàng đợi `failedQueue` để nhiều request 401 đồng thời chỉ gọi `/auth/refresh` đúng 1 lần rồi phát lại (*replay*) toàn bộ request đang chờ.
  - **Thu hồi JWT tức thì khi đổi/đặt lại mật khẩu hoặc bị khóa:** Trong `JwtFilter.doFilterInternal()`, mọi request có Bearer Token đều được tra `userRepository.findByEmail(email)`:
    1. Nếu `user.isLocked() || user.isDeleted()` → xóa `SecurityContextHolder` (hiệu lực khóa tức thì).
    2. Nếu `authService.isTokenRevokedByPasswordChange(signedJWT, user)` (`iat < user.passwordChangedAt`) → từ chối ngay.
    3. Đọc quyền hiện tại từ DB qua `authService.resolveCurrentScope(user)` (tránh trường hợp thay đổi role nhưng JWT cũ vẫn còn quyền cũ).
- **Phân quyền 2 lớp (`SecurityConfig.java` + `@EnableMethodSecurity`):**
  - Lớp URL: `.requestMatchers("/admin/**").hasAuthority("ROLE_ADMIN")`, mở `PUBLIC_URLS` (`/auth/**`, `/actuator/health/**`, `/actuator/info`, `/swagger-ui/**`, `/v3/api-docs/**`), mở `DispatcherType.ASYNC` cho SSE.
  - Lớp Method: `@PreAuthorize("hasAuthority('ROLE_ADMIN')")` đặt trên 11 Admin Controllers và các endpoint admin trong `ReportController`, `ChatController`.

### 7.2. Password & OTP Hashing (`BCryptPasswordEncoder`)

- Bean `PasswordEncoder` khai báo trong `SecurityConfig.java`: `new BCryptPasswordEncoder(10)` (cost factor 10, tự sinh salt ngẫu nhiên 128-bit cho từng hash).
- Được sử dụng ở **2 nơi trọng yếu**:
  1. Mật khẩu tài khoản (`users.password_hash`) trong `AuthService`, `UserService`, `PasswordResetService`, `AdminUserService`, `DataInitializer`.
  2. Mã OTP 6 chữ số & Reset Token (`user_verification.otp_code_hash`, `reset_token_hash`) trong `PasswordResetService.java` — kể cả nếu lộ bảng `user_verification`, kẻ tấn công vẫn không đọc được OTP hay reset token.

### 7.3. Rate Limiting (Chống Brute-Force & Bảo vệ Quota AI)

- Cài đặt tại `BE/src/main/java/com/hourlink/security/RateLimitingFilter.java` + `RateLimitService.java` + `RateLimitProperties.java`.
- Đăng ký tường minh trong `SecurityConfig` bằng `.addFilterAfter(rateLimitingFilter, JwtFilter.class)` và tắt auto-registration qua `FilterRegistrationBean.setEnabled(false)` để bảo đảm **`JwtFilter` luôn chạy trước**, giúp lấy được principal user cho các endpoint AI.
- Chính sách cấu hình tại `application.yml`:
  - `/auth/**`: tối đa **20 requests / 60 giây** theo IP (`X-Forwarded-For` hoặc `remoteAddr`).
  - `/ai-chat/**`, `/assignments/ai/**`, `/assignments/.../ai-suggest-grade`: tối đa **15 requests / 60 giây** theo `user:<email>` (hoặc IP nếu ẩn danh).
  - Trả các header chuẩn `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` và `429 Too Many Requests` + `Retry-After` khi vượt ngưỡng; giới hạn bộ nhớ tối đa `10.000` keys (`max-tracked-keys`).

### 7.4. Validation & Exception Handling Toàn cục

- **Validation (BE):** Sử dụng Jakarta Bean Validation (`@Valid` ở Controller kết hợp `@NotBlank`, `@Email`, `@Size`, `@Min`, `@Max`, `@NotNull` trong DTO) + kiểm tra nghiệp vụ ở Service (VD: `BigDecimal` kiểm tra tổng phân xử Escrow bằng `timeCreditAmount`).
- **Global Exception Handling (`BE/src/main/java/com/hourlink/common/exception/GlobalExceptionHandler.java`):**
  - `@ControllerAdvice` ánh xạ mọi ngoại lệ về JSON thống nhất `ApiResponse{status, message, data, timestamp}`: `AppException(ErrorCode)` → HTTP status tương ứng, `MethodArgumentNotValidException` → `400`, `HttpMessageNotReadableException` (lỗi UUID/JSON) → `400`, `AccessDeniedException` → `403`, `NotFoundException` → `404`, `MaxUploadSizeExceededException` → `400`, fallback `Exception` → `500` (`status: 9999`).
- **Chống Crash UI phía Client:**
  - `FE/src/components/AppErrorBoundary.tsx` (bọc tại `FE/app/_layout.tsx`) và `ADMIN/src/components/common/AdminErrorBoundary.tsx` (bọc tại `ADMIN/src/App.tsx`) chặn mọi lỗi render React để không trắng màn hình, cho phép nhấn *Thử lại* hoặc *Về Trang chủ*.
  - `FE/src/utils/installAlertBridge.ts` + `AppAlertPortal.web.tsx`: vá lỗi React Native Web để trống `Alert.alert()`, chuyển mọi hộp thoại xác nhận trên trình duyệt sang `AppAlertModal` render qua `ReactDOM.createPortal` (`zIndex: 2147483000`).
  - `FE/src/utils/navigation.ts` (`safeGoBack`): thay toàn bộ `router.back()` thô trên 38+ màn hình, kiểm tra `canGoBack()` + chống double-tap 350ms + fallback route an toàn.

### 7.5. Dependency Injection (DI)

- **Backend:** 100% **Constructor Injection** (qua `@RequiredArgsConstructor` hoặc constructor `@Autowired` tường minh có giữ constructor tương thích ngược cho unit test, như ở `NotificationService`, `AdminBroadcastService`, `RatingService`).
- **Frontend:** Manual DI Container tại `FE/src/di/container.ts` khởi tạo 5 Repository Implementations (`Auth`, `HelpRequest`, `Appointment`, `AiMatching`, `Assignment`) và tiêm vào 5 UseCases (`LoginUseCase`, `GetProfileUseCase`, `GetMyHelpRequestsUseCase`, `GetAppointmentsUseCase`, `GetAiSuggestionsUseCase`), giúp tách rời UI khỏi tầng gọi mạng/SQLite.

### 7.6. ORM, JPA/Hibernate & Transaction / Concurrency Management

- **JPA Auditing (`JpaConfig.java` + `BaseEntity.java`):** Tự sinh UUID `BINARY(16)` và tự điền `created_at` / `updated_at`.
- **Chống N+1 Query:** Sử dụng `@EntityGraph(attributePaths = "user")` trên `WalletRepository.findAll` và `findByUserIdForUpdate`.
- **Pessimistic Locking & Chống Deadlock (`WalletRepository.java` & `WalletService.java`):**
  - Mọi thao tác thay đổi số dư ví (`holdCredit`, `transferCredit`, `releaseCredit`, `resolveDisputeEscrow`) dùng `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) trong `@Transactional`.
  - Khi khóa đồng thời 2 ví (Học viên và Mentor trong `resolveDisputeEscrow`), `WalletService` **khóa theo thứ tự UUID tăng dần cố định** để loại bỏ nguy cơ deadlock giữa hai giao dịch đồng thời.
- **Idempotency (`wallet_transaction.idempotency_key` UNIQUE):** Mọi giao dịch phân xử tranh chấp (`DISPUTE_REFUND/SPEND/PAYOUT:<disputeId>`) và nhận thưởng nhiệm vụ tuần (`QUEST:<userId>:<questCode>:<periodKey>`) đều có khóa idempotency duy nhất chống cộng/trừ lặp.
- **Sau Commit (`TransactionSynchronizationManager.afterCommit`):** Toàn bộ tác vụ gọi bên ngoài (`NotificationStreamService.pushNotification`, `ExpoPushService.sendPushToUser`) chỉ chạy **sau khi MySQL đã commit thành công**, ngăn gửi thông báo "ma" khi transaction bị rollback.

### 7.7. Realtime Communication & Scheduled Jobs

| Công nghệ Realtime | Phạm vi sử dụng thực tế | File triển khai |
|---|---|---|
| **Server-Sent Events (SSE)** | Thông báo in-app realtime (`GET /api/notifications/stream`, 30/30 loại) | `NotificationStreamService.java`, `FE/src/api/notificationStream.ts`, `NotificationToast.tsx` |
| **Server-Sent Events (SSE)** | Trợ lý AI streaming từng token + Action Cards (`POST /api/ai-chat/stream`) | `AiChatService.java` (Java 21 Virtual Threads), `FE/src/api/aichat.ts`, `FloatingAiBubble.tsx` |
| **Firebase Firestore (Hybrid Mirror)** | Chat 1-1 realtime (`onSnapshot`), MySQL vẫn là nguồn sự thật | `FirebaseService.java`, `ChatService.java`, `FE/app/chat/[id].tsx`, `FE/src/lib/firebase.ts` |
| **Expo Push & Local Reminders** | Đẩy thông báo ngoài app & hẹn giờ cục bộ 24h/2h trên iOS/Android | `ExpoPushService.java`, `FE/src/services/pushNotifications.ts` |

**4 tác vụ chạy định kỳ (`@EnableScheduling`):**
1. `AppointmentService.processAppointmentLifecycle()` (mỗi 60s): chuyển `CONFIRMED → UPCOMING`, nhắc lịch, tự hủy lịch quá hạn.
2. `AssignmentReminderScheduler.processAssignmentReminders()` (mỗi 5 phút): nhắc bài sắp đến hạn 24h/2h & báo quá hạn.
3. `CommunityLifecycleService` (mỗi 60s): tự đóng/chuyển trạng thái hoạt động cộng đồng theo thời gian.
4. `NotificationStreamService.sendHeartbeats()` (mỗi 25s): gửi `event: heartbeat` giữ kết nối SSE sống.

### 7.8. File Upload, Pagination, Search & Offline-First Sync

- **File Upload (`CloudinaryService.java`, `application.yml`):** Hỗ trợ multipart tới `55MB` (`max-request-size: 56MB`) cho video/audio bài tập (≤ 50MB) và ảnh/tài liệu (≤ 10MB). Trên FE xử lý tách biệt `Platform.OS === 'web'` (`File`/`Blob`) vs Native (`{uri, name, type}`), đồng thời chạy **On-Device AI (`FE/src/ai/onDeviceAi.ts`)** chấm điểm chất lượng ảnh trước khi upload minh chứng.
- **Pagination & Dynamic Filtering:** Backend dùng `Spring Data Pageable` kết hợp `JpaSpecificationExecutor` (`Specification`) trên các bảng quản trị (`AdminUser`, `AdminWallet`, `AdminAppointment`, `AdminSkill`, `AdminAssignment`, `AdminAudit`, `AdminBroadcast`); ADMIN Web đồng nhất phân trang bằng component `ADMIN/src/components/common/Pagination.tsx`.
- **Offline-First & Sync Queue (`FE/src/offline/`):** SQLite cục bộ lưu 11 bảng (`cached_help_requests`, `cached_appointments`, `cached_notifications`, `cached_assignments`, `cached_assignment_details`, `cached_wallet_summary`, `cached_wallet_transactions`, `cached_skills`, `cached_categories`, `cached_ai_recommendations`, `offline_sync_queue`). Khi mạng phục hồi, `SyncManager.syncPendingActions()` đưa các thao tác bị kẹt `SYNCING` về `PENDING` rồi đồng bộ tuần tự theo thứ tự tạo, dừng lại nếu rớt mạng thật (`queuePolicy.ts`). Hỗ trợ xem offline cả `Explore`, `HelpRequests`, `HelpRequestDetail`, `AiSuggestScreen` (ưu tiên `CACHED_AI` rồi `recommendHelpersOnDevice`) và `AiChatPanel` (`offlineAiConcierge.ts`).

---

## PHẦN VIII. QUY TRÌNH CHẠY VÀ DEPLOYMENT

### 8.1. Cách khởi chạy từng thành phần ở môi trường phát triển (Local Dev)

1. **Khởi động Database MySQL 8.0, phpMyAdmin & AI Microservice bằng Docker Compose:**
   ```powershell
   docker compose -f BE/docker-compose.yml up -d mysql_db phpmyadmin ai
   ```
   *(Lưu ý: nếu máy có cổng `3308` bận, cấu hình `DB_PORT=13308` trong `BE/.env` — `docker-compose.yml` dùng `${DB_PORT:-3308}:3306` và `application.yml` đọc cùng biến `${DB_PORT:3308}`.)*
2. **Nạp dữ liệu Demo đầy đủ & idempotent (tùy chọn — chạy lặp nhiều lần không nhân đôi, 0 ví lệch):**
   ```powershell
   .\scripts\seed-demo.ps1
   ```
3. **Khởi chạy Backend Spring Boot (Java 21):**
   ```powershell
   cd BE
   .\mvnw.cmd spring-boot:run
   ```
   - Backend chạy tại `http://localhost:8085/api` (Swagger UI: `http://localhost:8085/api/swagger-ui.html`, Healthcheck: `http://localhost:8085/api/actuator/health`).
   - Khi khởi động, Flyway tự chạy `V1 → V7`, Hibernate kiểm định schema (`validate`), và `DataInitializer` tạo sẵn 3 Role, tài khoản `admin@hourlink.vn` (nếu chưa có) cùng 8 danh mục kỹ năng.
4. **Khởi chạy Frontend Mobile & Web (`FE/`):**
   ```powershell
   cd FE
   npm install --legacy-peer-deps
   npm run web        # Chạy trên trình duyệt Web (Expo Metro)
   # hoặc:
   npm run start:lan  # Chạy Expo Go trên điện thoại thật qua mạng LAN
   ```
5. **Khởi chạy Admin Web Portal (`ADMIN/`):**
   ```powershell
   cd ADMIN
   npm install
   npm run dev        # Mặc định Vite chạy tại http://localhost:5173
   ```

### 8.2. Các file cấu hình và biến môi trường quan trọng

| File cấu hình | Biến môi trường chính | Giá trị mặc định / Ghi chú |
|---|---|---|
| `BE/src/main/resources/application.yml` & `BE/.env` | `SERVER_PORT`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` | `8085`, `3308` (local override qua `.env`), `root` / `root`. Spring tự nạp `optional:file:.env[.properties],optional:file:BE/.env[.properties]`. |
| | `FLYWAY_ENABLED`, `JPA_DDL_AUTO` | `true`, `validate` (bắt buộc schema khớp tuyệt đối Entity). |
| | `JWT_SIGNER_KEY` | Khóa bí mật HS512 (≥ 64 bytes); `valid-duration: 86400s`, `refreshable-duration: 604800s`. |
| | `AI_SERVICE_URL` | `http://127.0.0.1:8000` (local) hoặc `http://ai:8000` (trong mạng Docker). |
| | `GEMINI_API_KEY`, `GEMINI_MODEL` | Mặc định `gemini-3.5-flash-lite`; để trống sẽ tự dùng Context-Aware Fallback. |
| | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Lưu trữ ảnh/video/tài liệu trên Cloudinary. |
| | `MAIL_USERNAME`, `MAIL_PASSWORD` | Gmail SMTP (Port 587 STARTTLS) gửi OTP quên mật khẩu. |
| | `FIREBASE_CREDENTIALS` | Mặc định `classpath:firebase-service-account.json` (fail-soft nếu thiếu). |
| | `RATE_LIMIT_ENABLED`, `RATE_LIMIT_AUTH_MAX`, `RATE_LIMIT_AI_MAX` | `true`, `20` req/60s, `15` req/60s. |
| `FE/src/constants/Config.ts` | `EXPO_PUBLIC_API_URL` | Tự dò `http://localhost:8085/api` trên Web dev và IPv4 LAN máy Metro trên Expo Go; prod fallback `https://api.hourlink.vn/api`. |
| `ADMIN/src/constants/config.ts` | `VITE_API_URL` | Địa chỉ API Backend cho cổng Admin Web. |

### 8.3. Docker, Docker Compose & Quy trình Build / CI-CD

**1. Docker Compose Stack thống nhất (`BE/docker-compose.yml`, project name `hourlink`, mạng nội bộ `backend`):**
- `mysql_db` (`mysql:8.0.40`, volume `db_data`, healthcheck `mysqladmin ping`).
- `phpmyadmin` (Port `8081:80`).
- `app` (`BE/Dockerfile`: multi-stage build `maven:3.9.8-amazoncorretto-21` → runtime `amazoncorretto:21.0.4`, healthcheck `curl /api/actuator/health`, volumes `hourlink_logs`, `hourlink_uploads`).
- `ai` (`AI/Dockerfile`: `python:3.11-slim` + PyTorch CPU `2.2.2` + `sentence-transformers 2.5.1`, volume `ai_hf_cache` tránh tải lại model HuggingFace, healthcheck `curl /health`).

**2. Quy trình CI tự động 5 Jobs (`.github/workflows/ci.yml` — chạy trên mọi push/PR vào `main`, `develop`):**
1. `fe-typecheck-and-test`: Node 22 → `npm ci --legacy-peer-deps` → `npm run typecheck` (`tsc --noEmit`) → `npm test -- --ci` (24 suites, 142 tests).
2. `admin-lint-and-build`: Node 22 → `npm ci` → `npm run lint` (`oxlint`) → `npm run build` (`tsc -b && vite build`).
3. `be-test`: Java 21 Temurin → `./mvnw test` (280 JUnit tests).
4. `be-flyway-verify`: Dựng MySQL 8.0.40 thật trên runner → chạy `flyway:migrate flyway:validate` trên cả 2 kịch bản: **DB trống hoàn toàn (`V1 → V7`)** và **DB đã tồn tại (`baselineOnMigrate=true`)**.
5. `ai-test`: Python 3.11 → `requirements-test.txt` → `python -m unittest discover` (kiểm thử bộ phân loại & chấm điểm trùng lịch).

**3. Quy trình CD Đóng gói & Ký số Android tự động (`.github/workflows/fastlane-android-release.yml` + `FE/fastlane/Fastfile`):**
- Kích hoạt khi push Git Tag `v*` (VD `v1.0.0`) hoặc `workflow_dispatch`.
- Runner `ubuntu-latest` chạy: Node 22 + JDK 17 + Ruby 3.2 (Fastlane) → `npm run typecheck` → `npx expo prebuild --platform android --clean --no-install` → giải mã keystore từ GitHub Secret `ANDROID_KEYSTORE_BASE64` (hoặc tự tạo keystore RSA 2048-bit dự phòng) → `bundle exec fastlane android build_apk` / `build_aab` → tính SHA-256 checksum → upload Artifact & xuất bản **GitHub Release** đính kèm `hourlink-release.apk`.

### 8.4. Sơ đồ Deployment & CI/CD Architecture

```mermaid
flowchart LR
    DEV["Developer Push / Tag v*\n(develop / main)"] --> GH["GitHub Actions"]

    subgraph CI["CI Pipeline (.github/workflows/ci.yml)"]
        J1["FE Typecheck & Jest"]
        J2["ADMIN oxlint & Vite Build"]
        J3["BE 280 JUnit Tests"]
        J4["Flyway Verify (MySQL 8)"]
        J5["AI Python Unittest"]
    end

    subgraph CD["CD Release (fastlane-android-release.yml)"]
        FL["Expo Prebuild + Fastlane\nGradle assembleRelease + Sign"]
        REL["GitHub Releases\n(Signed APK + SHA256)"]
    end

    subgraph Runtime["Runtime Stack (BE/docker-compose.yml)"]
        BE_C["hourlink_be (:8085)\nSpring Boot 3.2.5 / JDK 21"]
        AI_C["hourlink_ai (:8000)\nFastAPI + MiniLM-L12-v2"]
        DB_C["hourlink_mysql (:3308)\nMySQL 8.0.40 + db_data"]
        PMA["hourlink_phpmyadmin (:8081)"]
    end

    subgraph WebMobile["Clients"]
        ADM_WEB["ADMIN Static SPA\n(Vite dist/)"]
        APP_MOB["HourLink Mobile APK / Expo Web"]
    end

    DEV --> CI
    DEV -->|"Tag v*"| FL --> REL
    REL --> APP_MOB
    J2 --> ADM_WEB
    ADM_WEB -->|"HTTPS REST"| BE_C
    APP_MOB -->|"HTTPS REST + SSE"| BE_C
    BE_C -->|"Bridge network: backend"| AI_C
    BE_C -->|"JDBC + Flyway"| DB_C
    PMA --> DB_C
```

---

## PHẦN IX. TỔNG HỢP KIẾN THỨC PHỤC VỤ THI VẤN ĐÁP

Danh sách 30 câu hỏi kỹ thuật chia đúng 10 nhóm chuyên môn, bám sát 100% source code thực tế để sinh viên trả lời tự tin trước hội đồng.

---

### 1. Câu hỏi tổng quan về hệ thống

#### Q1.1. HourLink giải quyết vấn đề gì và khác gì so với nền tảng gia sư truyền thống?
- **Trả lời ngắn gọn:** HourLink vận hành theo mô hình **Ngân hàng Thời gian (*Time Banking*)**, dùng **Time Credit (`1 giờ = 1 TC`)** thay vì tiền mặt. Mọi người vừa là học viên vừa có thể là mentor hoặc tình nguyện viên cộng đồng để kiếm TC học kỹ năng mới.
- **Giải thích kỹ thuật chi tiết:** Thay vì tích hợp cổng thanh toán tiền thật, hệ thống xây dựng một sổ cái nội bộ (*Internal Ledger*) gồm bảng `wallet` và `wallet_transaction` với cơ chế Escrow (`HOLD` → `SPEND`/`EARN` hoặc `RELEASE`), kèm AI Matching ghép cặp theo ngữ nghĩa + lịch rảnh thực tế và Admin phân xử tranh chấp nguyên tử.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/wallet/service/WalletService.java`, `BE/src/main/java/com/hourlink/aimatching/service/AimatchingService.java`.

#### Q1.2. Hệ thống có bao nhiêu loại người dùng và phân tách giao diện như thế nào?
- **Trả lời ngắn gọn:** Có 3 vai trò: **Cá nhân (`ROLE_USER`)**, **Tổ chức (`ROLE_ORGANIZATION`)** dùng chung ứng dụng Mobile/Web (`FE/`), và **Quản trị viên (`ROLE_ADMIN`)** dùng cổng Web riêng (`ADMIN/`).
- **Giải thích kỹ thuật chi tiết:** Trong `FE/`, tab Trang chủ rẽ nhánh hiển thị `IndividualHomeScreen.tsx` hoặc `OrganizationHomeScreen.tsx` dựa trên `role` và `userType`. Cổng `ADMIN/` chỉ cho phép tài khoản có `ROLE_ADMIN` và toàn bộ 61 API `/api/admin/**` bị khóa cứng ở cả `SecurityConfig` lẫn `@PreAuthorize`.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/config/DataInitializer.java`, `BE/src/main/java/com/hourlink/config/SecurityConfig.java`, `FE/app/(tabs)/home.tsx`.

#### Q1.3. Nếu mất mạng hoặc Gemini API hết quota ngay lúc bảo vệ, app có bị crash không?
- **Trả lời ngắn gọn:** Không. Hệ thống có sẵn 3 tầng phòng thủ: **Offline-First SQLite** trên Mobile, **Context-Aware Fallback** cho Trợ lý AI & AI Co-pilot, và **ErrorBoundary** toàn cục trên cả FE lẫn ADMIN.
- **Giải thích kỹ thuật chi tiết:** Khi mất mạng, `FE/src/offline/database.ts` nạp cache yêu cầu, lịch hẹn, bài tập, ví và thông báo từ SQLite. Khi Gemini lỗi hoặc thiếu `GEMINI_API_KEY`, `AiChatService` chuyển sang `ContextAwareFallback` vẫn đọc dữ liệu thật từ MySQL và trả Action Cards; `AssignmentAiService` trả mẫu gợi ý theo barem thật.
- **Minh chứng code:** `FE/src/offline/database.ts`, `BE/src/main/java/com/hourlink/aichat/service/ContextAwareFallback.java`, `FE/src/components/AppErrorBoundary.tsx`.

---

### 2. Câu hỏi về kiến trúc phần mềm

#### Q2.1. Tại sao chọn Modular Monolith (Spring Boot) kết hợp 1 Microservice Python AI thay vì Microservices toàn phần?
- **Trả lời ngắn gọn:** Nghiệp vụ lõi (Lịch hẹn, Ví Escrow, Tranh chấp, Bài tập) cần **ACID transaction cục bộ** trên cùng MySQL để không lệch tiền, nên Modular Monolith là tối ưu; riêng AI/NLP cần hệ sinh thái Python (`scikit-learn`, `sentence-transformers`) nên tách thành 1 service FastAPI độc lập.
- **Giải thích kỹ thuật chi tiết:** Nếu tách Wallet và Appointment thành 2 microservice sẽ phải xử lý distributed transaction (Saga/2PC) rất phức tạp và dễ lệch trạng thái. Với 21 package domain trong `BE/`, ta vừa có ranh giới module rõ ràng vừa giữ được `@Transactional` + `SELECT ... FOR UPDATE` đơn giản, còn AI chạy container riêng `hourlink_ai` (`:8000`) không làm nặng JVM.
- **Minh chứng code:** `BE/docker-compose.yml`, `BE/src/main/java/com/hourlink/aimatching/service/AimatchingService.java`, `AI/main.py`.

#### Q2.2. Clean Architecture 3 lớp trên Frontend được áp dụng thực tế ra sao?
- **Trả lời ngắn gọn:** FE tách lớp `domain/` (Entities, Repository Interfaces, UseCases), `data/` (Repository Implementations, Mappers) và lắp ghép qua `FE/src/di/container.ts`, giúp màn hình UI không phụ thuộc trực tiếp vào Axios hay SQLite.
- **Giải thích kỹ thuật chi tiết:** Ví dụ khi màn hình gọi `container.getMyHelpRequestsUseCase.execute()`, `HelpRequestRepositoryImpl` tự gọi REST API và tự fallback về `getLocalHelpRequests()` (SQLite) khi offline. Nếu sau này đổi REST sang GraphQL hay đổi thư viện cache, UI không phải sửa.
- **Minh chứng code:** `FE/src/di/container.ts`, `FE/src/domain/`, `FE/src/data/repositories/`.

#### Q2.3. Nếu bỏ hoặc thay thế Firebase Firestore thì hệ thống Chat có bị hỏng không?
- **Trả lời ngắn gọn:** Không hỏng nghiệp vụ. MySQL mới là nguồn sự thật (*ground truth*), còn Firestore chỉ là kênh đẩy realtime **fail-soft**.
- **Giải thích kỹ thuật chi tiết:** Khi gửi tin nhắn, `ChatService` lưu vào bảng `chat_message` trên MySQL trước rồi mới gọi `FirebaseService.mirrorMessage()` trong khối bắt lỗi không ném exception. Ở FE (`FE/app/chat/[id].tsx`), nếu không có cấu hình Firebase hoặc mất kết nối Firestore, màn chat tự động chuyển sang polling REST định kỳ nên tin nhắn vẫn truyền nhận đủ.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/common/service/FirebaseService.java`, `FE/app/chat/[id].tsx`.

---

### 3. Câu hỏi về Frontend và Backend

#### Q3.1. Tại sao FE dùng Expo Router có các cặp file `.tsx` và `.web.tsx`?
- **Trả lời ngắn gọn:** Vì một số thư viện chỉ chạy trên Native (iOS/Android) sẽ gây lỗi trên Web như `react-native-maps`, `expo-sqlite` hay `Alert.alert()` rỗng của React Native Web. Metro bundler tự chọn file `.web.tsx` khi build Web và `.tsx` khi build Mobile.
- **Giải thích kỹ thuật chi tiết:** Dự án tách 4 cặp nền tảng chuẩn: `ExploreRegionMap(.web).tsx` (Leaflet OSM trên Web vs `react-native-maps` trên Mobile), `MapPickerModal(.web).tsx`, `AppAlertPortal(.web).tsx` & `NotificationToastPortal(.web).tsx` (dùng `ReactDOM.createPortal` với `position: fixed` trên Web để nổi trên mọi Modal), và `database(.web).ts`.
- **Minh chứng code:** `FE/src/components/ExploreRegionMap.web.tsx`, `FE/src/components/NotificationToastPortal.web.tsx`, `FE/src/utils/installAlertBridge.ts`.

#### Q3.2. Làm sao FE tránh được lỗi 401 liên hoàn khi Access Token hết hạn lúc có nhiều API chạy song song?
- **Trả lời ngắn gọn:** Axios response interceptor dùng cờ khóa `isRefreshing` và hàng đợi `failedQueue` để chỉ gọi `/api/auth/refresh` **đúng 1 lần**, các request 401 khác chờ nhận token mới rồi tự chạy lại.
- **Giải thích kỹ thuật chi tiết:** Khi request đầu tiên gặp 401 (và không phải URL `/auth/`), `isRefreshing = true` được bật, các request đồng thời đẩy Promise vào `failedQueue`. Vì BE dùng **Refresh Token Rotation** (token cũ bị blacklist ngay sau khi refresh), FE bắt buộc lưu cả `newToken` lẫn `newRefreshToken` mới, rồi gọi `processQueue(null, newToken)`. Nếu refresh thất bại, `onUnauthorized()` kích hoạt logout sạch.
- **Minh chứng code:** `FE/src/api/axiosInstance.ts`, `ADMIN/src/api/axiosInstance.ts`.

#### Q3.3. Tại sao `NotificationStreamService` trên BE không được gắn `@Transactional`?
- **Trả lời ngắn gọn:** Vì kết nối SSE sống tới **30 phút** (`STREAM_TIMEOUT_MS`), nếu gắn `@Transactional` thì mỗi người dùng online sẽ chiếm chết 1 kết nối HikariCP (`maximum-pool-size: 10`), chỉ cần 10 người mở app là treo toàn bộ hệ thống.
- **Giải thích kỹ thuật chi tiết:** Trong `NotificationController.streamNotifications()`, `NotificationService.subscribeMyNotifications()` chỉ đọc nhanh user + `unreadCount` rồi trả ngay `SseEmitter` ra khỏi tầng DB. Mọi sự kiện đẩy sau này đều chạy trong `TransactionSynchronizationManager.afterCommit()` sau khi transaction DB đã đóng hoàn toàn.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/notification/service/NotificationStreamService.java`, `BE/src/main/java/com/hourlink/notification/service/NotificationService.java`.

---

### 4. Câu hỏi về Database

#### Q4.1. Tại sao dùng UUID (`BINARY(16)`) làm Primary Key thay vì `BIGINT AUTO_INCREMENT`?
- **Trả lời ngắn gọn:** UUID `BINARY(16)` không lộ số lượng bản ghi/tránh bị dò ID tuần tự (IDOR), an toàn khi sinh ID phân tán hoặc ghép dữ liệu giữa Mobile Offline & Backend, và lưu nhị phân 16 byte gọn hơn nhiều so với chuỗi `VARCHAR(36)`.
- **Giải thích kỹ thuật chi tiết:** Tất cả Entity nghiệp vụ kế thừa `BaseEntity` với `@GeneratedValue(strategy = GenerationType.UUID)` và `@Column(columnDefinition = "BINARY(16)")`. Hibernate 6 tự sinh UUID ngay khi `persist()` nên ứng dụng có thể biết trước ID trước khi flush (trừ bảng `role` dùng `role_id` và `invalidated_token` dùng `jti` dạng `VARCHAR`).
- **Minh chứng code:** `BE/src/main/java/com/hourlink/common/entity/BaseEntity.java`, `BE/src/main/resources/db/migration/V1__baseline_schema.sql`.

#### Q4.2. Hệ thống đảm bảo bất biến sổ cái Ví Time Credit bằng cách nào ở tầng Database?
- **Trả lời ngắn gọn:** Kết hợp **3 cơ chế**: Khóa bi quan `FOR UPDATE`, khóa duy nhất `idempotency_key` (`UNIQUE`) trên bảng `wallet_transaction`, và câu truy vấn đối soát tự động phương trình `(balance + held_amount) == (total_earned - total_used)`.
- **Giải thích kỹ thuật chi tiết:** Mọi biến động số dư đều chạy trong `@Transactional` trên bản ghi khóa bằng `WalletRepository.findByUserIdForUpdate`. Trang Quản trị Ví gọi `WalletRepository.getOverview()` kiểm đếm `inconsistentWallets` (sai số `> 0.009`), giúp Admin phát hiện ngay nếu có bất kỳ sai lệch sổ cái nào.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/wallet/repository/WalletRepository.java`, `BE/src/main/java/com/hourlink/wallet/service/WalletService.java`.

#### Q4.3. Tại sao phải dùng Flyway + `hibernate.ddl-auto: validate` thay vì `ddl-auto: update`?
- **Trả lời ngắn gọn:** `ddl-auto: update` rất nguy hiểm trong thực tế (không kiểm soát được thứ tự thay đổi, không xóa/sửa ràng buộc an toàn, khó đồng bộ giữa các máy). Flyway phiên bản hóa từng file SQL (`V1 → V7`) và `validate` đảm bảo Entity khớp 100% với schema thực tế.
- **Giải thích kỹ thuật chi tiết:** Ngoài việc chạy tự động khi BE boot (`baseline-on-migrate: true`), CI GitHub Actions còn có job riêng `be-flyway-verify` dựng MySQL 8.0.40 thật để test cả 2 kịch bản: migrate từ DB trắng (`V1 → V7`) và nâng cấp từ DB đã có `V1`. Các index phục vụ scheduler (`V2`) và bảng mới (`V3..V7`) đều có lịch sử kiểm soát rõ ràng.
- **Minh chứng code:** `BE/src/main/resources/application.yml`, `BE/src/main/resources/db/migration/V1..V7`, `.github/workflows/ci.yml`.

---

### 5. Câu hỏi về API

#### Q5.1. Dự án chuẩn hóa cấu trúc Response và xử lý lỗi API như thế nào?
- **Trả lời ngắn gọn:** Mọi API người dùng trả về bọc thống nhất `ApiResponse<T>{status, message, data, timestamp}`, còn lỗi từ mọi tầng đều gom về 1 điểm duy nhất là `GlobalExceptionHandler` (`@ControllerAdvice`).
- **Giải thích kỹ thuật chi tiết:** Lỗi nghiệp vụ ném `AppException(ErrorCode)` sẽ map đúng HTTP status (`400/401/403/404/409`) và thông điệp tiếng Việt thân thiện; lỗi `@Valid` lấy thông điệp field đầu tiên; lỗi file vượt `55MB` bắt `MaxUploadSizeExceededException`; lỗi bất ngờ trả `500` với mã nội bộ `9999` và ghi log stacktrace phía server.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/common/response/ApiResponse.java`, `BE/src/main/java/com/hourlink/common/exception/GlobalExceptionHandler.java`.

#### Q5.2. Làm sao tránh trường hợp FE gọi sai đường dẫn API hoặc bị lỗi 404/405 trên BE?
- **Trả lời ngắn gọn:** Toàn bộ lời gọi HTTP trên FE và ADMIN đều gom tập trung trong `FE/src/api/` (21 file) và `ADMIN/src/api/` (13 file), khớp 1-1 với 29 Controller / 198 endpoints của BE, kèm Swagger UI (`/api/swagger-ui.html`) để đối chiếu contract.
- **Giải thích kỹ thuật chi tiết:** Ngoài ra `AppointmentController` hỗ trợ các alias path (`{"/appointment", "/appointments"}`, `{"", "/my", "/my-appointments"}`) để tương thích ngược giữa các màn hình Mobile/Web và giữ contract ổn định.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/appointment/controller/AppointmentController.java`, `FE/src/api/`, `ADMIN/src/api/`.

#### Q5.3. API SSE `/api/notifications/stream` và `/api/ai-chat/stream` khác gì REST JSON thông thường?
- **Trả lời ngắn gọn:** Thay vì đóng kết nối ngay sau 1 JSON response, API SSE trả về `SseEmitter` với `Content-Type: text/event-stream` để server chủ động đẩy liên tục nhiều gói `event:` / `data:` trên 1 kết nối HTTP duy nhất.
- **Giải thích kỹ thuật chi tiết:** Controller đặt `Cache-Control: no-cache`, `X-Accel-Buffering: no` để tắt buffer trung gian; `SecurityConfig` mở `.dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()` để bước async dispatch sau khi đã xác thực JWT không bị chặn 401; phía FE dùng `expo/fetch` đọc `response.body.getReader()` và tách frame bằng `parseSseChunk` (tương thích cả Web lẫn Expo Go).
- **Minh chứng code:** `BE/src/main/java/com/hourlink/notification/controller/NotificationController.java`, `FE/src/api/sse.ts`, `FE/src/api/notificationStream.ts`.

---

### 6. Câu hỏi về các luồng nghiệp vụ

#### Q6.1. Chuyện gì xảy ra nếu 2 học viên cùng đặt 1 Mentor vào cùng khung giờ, hoặc 1 học viên bấm xác nhận 2 buổi làm vượt quá số dư ví?
- **Trả lời ngắn gọn:** Cả hai tình huống đều bị chặn an toàn: đặt lịch kiểm tra xung đột khung giờ trước khi tạo/xác nhận, còn trừ/tạm giữ ví dùng **Pessimistic Write Lock (`FOR UPDATE`)** nên 2 giao dịch phải xếp hàng tuần tự, giao dịch sau thấy không đủ `balance` sẽ bị rollback ngay với mã `INSUFFICIENT_CREDIT`.
- **Giải thích kỹ thuật chi tiết:** Trong `AppointmentService.respondAppointment(CONFIRM)`, hệ thống vừa kiểm tra lại chồng lấn lịch của cả 2 bên vừa gọi `WalletService.holdCredit()` trong cùng `@Transactional`. Do dòng `wallet` bị khóa ghi cấp DB, không bao giờ xảy ra hiện tượng *Race Condition* làm âm số dư (`balance < 0`).
- **Minh chứng code:** `BE/src/main/java/com/hourlink/appointment/service/AppointmentService.java`, `BE/src/main/java/com/hourlink/wallet/service/WalletService.java`.

#### Q6.2. Khi Admin phân xử tranh chấp `SPLIT_ESCROW`, làm sao tránh deadlock giữa 2 ví và tránh bấm đúp giải ngân 2 lần?
- **Trả lời ngắn gọn:** Tránh deadlock bằng cách **khóa 2 ví theo thứ tự UUID cố định** (`compareTo`), và tránh giải ngân 2 lần bằng **3 `idempotency_key` duy nhất** lưu trong bảng `wallet_transaction`.
- **Giải thích kỹ thuật chi tiết:** Nếu Transaction A khóa ví U1 rồi chờ U2 trong khi Transaction B khóa U2 rồi chờ U1 sẽ gây deadlock; sắp xếp theo UUID đảm bảo mọi transaction luôn xin lock cùng một chiều. Song song đó, `BigDecimal` kiểm tra `refund + payout == heldAmount`, rồi kiểm tra `existsByIdempotencyKey("DISPUTE_REFUND:" + disputeId)` cộng với ràng buộc `UNIQUE` ở MySQL đảm bảo tính *idempotent* tuyệt đối.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/wallet/service/WalletService.java` (`resolveDisputeEscrow`).

#### Q6.3. Tại sao trước đây Admin gửi Broadcast không nổi realtime lên FE, và hiện tại xử lý tối ưu hiệu năng thế nào khi gửi tới hàng trăm người?
- **Trả lời ngắn gọn:** Trước đây `AdminBroadcastService` chỉ gọi `notificationRepository.saveAll()` mà quên đẩy sang `NotificationStreamService`. Bản sửa hiện tại chỉ đẩy SSE cho **những user đang thực sự online** (`hasActiveSubscribers`) sau khi DB commit, không truy vấn thừa cho người offline.
- **Giải thích kỹ thuật chi tiết:** `hasActiveSubscribers(userId)` tra cứu `ConcurrentHashMap` trong RAM với độ phức tạp $O(1)$. Nếu gửi tới 1.000 người nhưng chỉ có 15 người đang mở app, BE chỉ tính `unreadCount` và gửi SSE đúng 15 lần trong `afterCommit`, vừa giữ độ trễ dưới 1 giây vừa tránh nghẽn DB.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/admin/service/AdminBroadcastService.java`, `BE/src/test/java/com/hourlink/admin/service/AdminBroadcastServiceTest.java`.

---

### 7. Câu hỏi về bảo mật

#### Q7.1. JWT là Stateless, vậy làm sao hệ thống vô hiệu hóa ngay token cũ khi user đổi mật khẩu, quên mật khẩu hoặc bị Admin khóa tài khoản?
- **Trả lời ngắn gọn:** Kết hợp bảng `invalidated_token` (cho logout & refresh rotation) với cột `users.password_changed_at` và kiểm tra trạng thái `is_locked`/`is_deleted` ngay trong `JwtFilter`.
- **Giải thích kỹ thuật chi tiết:** Mỗi khi đổi/đặt lại mật khẩu, `password_changed_at` được gán bằng thời điểm hiện tại. Khi có request kèm JWT cũ, `AuthService.isTokenRevokedByPasswordChange()` so sánh `iat` của JWT với `password_changed_at`; nếu phát hành trước khi đổi mật khẩu → bị từ chối ngay (`401`). Cơ chế này không cần lưu hàng trăm access token vào blacklist mà vẫn thu hồi toàn bộ phiên cũ chỉ bằng 1 cột timestamp.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/security/JwtFilter.java`, `BE/src/main/java/com/hourlink/auth/service/PasswordResetService.java`, `BE/src/test/java/com/hourlink/security/JwtPasswordRevocationTest.java`.

#### Q7.2. Hệ thống chống tấn công Brute-Force đăng nhập / OTP và chống lạm dụng quota Gemini AI như thế nào?
- **Trả lời ngắn gọn:** Qua 2 lớp: `RateLimitingFilter` giới hạn tốc độ theo cửa sổ trượt (20 req/60s cho `/auth/**` theo IP, 15 req/60s cho API AI theo User) và trong `PasswordResetService` giới hạn gửi lại OTP 60s, TTL 10 phút, tối đa 5 lần nhập sai.
- **Giải thích kỹ thuật chi tiết:** `RateLimitingFilter` đặt ngay sau `JwtFilter` để nhận diện đúng `user:<email>` cho các endpoint AI. Ngoài ra `RateLimitService` giới hạn tối đa `10.000` keys để tránh kẻ tấn công giả mạo IP làm tràn RAM (OOM). Khi vượt ngưỡng, server trả HTTP `429` kèm `Retry-After`.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/security/RateLimitingFilter.java`, `BE/src/main/java/com/hourlink/security/RateLimitService.java`, `BE/src/main/java/com/hourlink/auth/service/PasswordResetService.java`.

#### Q7.3. Làm sao bảo vệ quyền riêng tư vị trí của Mentor trên Bản đồ Khám phá và tránh XSS/Open Redirect khi mở liên kết bài nộp?
- **Trả lời ngắn gọn:** Bản đồ không lưu hay hiển thị tọa độ GPS nhà riêng của Mentor mà ánh xạ theo tâm 63 tỉnh/thành kết hợp độ lệch *golden-angle* làm mờ trong bán kính ~1km; mọi liên kết ngoài đều đi qua `normalizeExternalUrl()` chặn `javascript:` và `data:`.
- **Giải thích kỹ thuật chi tiết:** Trên `FE/src/utils/regionalMap.ts`, tọa độ mỗi Mentor chỉ suy ra từ tên tỉnh/thành (`user.region`) rồi rải đều nhẹ quanh tâm khu vực để các ghim không chồng lên nhau. Với link bài tập/tài liệu, `FE/src/utils/shareText.ts` chỉ cho phép `http:`, `https:`, `mailto:`, `tel:`, tự thêm `https://` cho domain trần và mở tab Web với `noopener,noreferrer`.
- **Minh chứng code:** `FE/src/utils/regionalMap.ts`, `FE/src/utils/shareText.ts`, `FE/src/utils/__tests__/shareText.test.ts`.

---

### 8. Câu hỏi về công nghệ và framework

#### Q8.1. AI Matching kết hợp TF-IDF + Logistic Regression với SentenceTransformer (`MiniLM-L12-v2`) để làm gì?
- **Trả lời ngắn gọn:** TF-IDF bắt chính xác từ khóa chuyên ngành ("Spring Boot", "IELTS", "Figma"), còn `paraphrase-multilingual-MiniLM-L12-v2` hiểu ngữ nghĩa tiếng Việt đồng nghĩa ("làm web backend Java" ≈ "Spring Boot"). Phối hợp *Hybrid* giúp độ chính xác cao hơn dùng riêng từng mô hình.
- **Giải thích kỹ thuật chi tiết:** Mô hình phân loại được huấn luyện offline trên 6.400 mẫu (`hourlink_skill_dataset_v3.csv`) và lưu vào `AI/model_category.pkl` để khởi động nhanh. Khi gợi ý Mentor (`/api/ai/recommend`), `AI/schedule_scoring.py` tính điểm tổng hợp `60% semantic + 20% schedule_overlap + 20% reputation` — ưu tiên Mentor thực sự dạy đúng mảng và rảnh đúng giờ học viên cần.
- **Minh chứng code:** `AI/main.py`, `AI/hybrid_classifier.py`, `AI/schedule_scoring.py`, `AI/test_schedule_scoring.py`.

#### Q8.2. Tại sao dùng Java 21 Virtual Threads trong `AiChatService`?
- **Trả lời ngắn gọn:** Mỗi cuộc hỏi đáp Trợ lý AI phải mở kết nối mạng chờ Gemini stream dữ liệu trong nhiều giây (tác vụ I/O-bound). Dùng `Executors.newVirtualThreadPerTaskExecutor()` giúp phục vụ đồng thời rất nhiều phiên stream mà không làm cạn thread pool của Tomcat.
- **Giải thích kỹ thuật chi tiết:** Khi `AiChatController.stream()` trả ngay `SseEmitter`, luồng servlet của Tomcat được giải phóng lập tức; toàn bộ công việc đọc DB context và đọc từng dòng SSE từ `HttpClient` sang Gemini chạy trên Virtual Thread siêu nhẹ của Java 21.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/aichat/service/AiChatService.java` (dòng 56: `Executors.newVirtualThreadPerTaskExecutor()`).

#### Q8.3. Tại sao FE kết hợp cả Zustand và TanStack React Query, còn ADMIN dùng TanStack Query + Table?
- **Trả lời ngắn gọn:** **Zustand** quản lý trạng thái toàn cục nhẹ, cập nhật tức thì không cần Provider lồng nhau (Auth, Notification SSE, Wallet, Chat unread); **TanStack Query** chuyên xử lý server state (caching, retry, invalidation, loading/refetch) đặc biệt mạnh trên 12 trang dữ liệu bảng của ADMIN.
- **Giải thích kỹ thuật chi tiết:** Ví dụ khi `NotificationToast` nhận sự kiện SSE ngoài luồng component màn hình, nó gọi thẳng `useNotificationStore.getState().upsertNotification(...)` mà không cần truyền props xuyên nhiều tầng; mọi biểu tượng chuông ở Home cá nhân, Home tổ chức, Profile và màn Thông báo tự động re-render ngay lập tức.
- **Minh chứng code:** `FE/src/store/notificationStore.ts`, `FE/src/components/NotificationToast.tsx`, `ADMIN/src/App.tsx`.

---

### 9. Câu hỏi về Docker và Deployment

#### Q9.1. `BE/Dockerfile` và `AI/Dockerfile` được tối ưu như thế nào khi đóng gói container?
- **Trả lời ngắn gọn:** `BE/Dockerfile` dùng **Multi-stage Build** (stage build bằng Maven + Corretto 21, stage chạy chỉ copy file `.jar` sang `amazoncorretto:21.0.4`) và BuildKit cache `.m2`; `AI/Dockerfile` cài bản **PyTorch CPU** gọn nhẹ và mount volume `ai_hf_cache` để không phải tải lại model HuggingFace mỗi lần restart.
- **Giải thích kỹ thuật chi tiết:** Tách build/runtime giúp ảnh Docker BE gọn và không chứa mã nguồn/Maven trong production container. Trong `BE/docker-compose.yml`, tất cả 4 container (`mysql_db`, `phpmyadmin`, `app`, `ai`) nối chung mạng bridge `backend` và đều có `healthcheck` (`mysqladmin ping`, `/api/actuator/health`, `/health`).
- **Minh chứng code:** `BE/Dockerfile`, `AI/Dockerfile`, `BE/docker-compose.yml`.

#### Q9.2. Pipeline CI/CD trên GitHub Actions đang kiểm soát chất lượng dự án như thế nào?
- **Trả lời ngắn gọn:** Gồm **2 workflow tự động**: `ci.yml` chạy **5 job song song** mỗi khi push/PR (FE TypeScript + 130 Jest tests, ADMIN `oxlint` + Vite build, BE 280 JUnit tests, Flyway verify trên MySQL 8 thật, AI Python unittest) và `fastlane-android-release.yml` tự build + ký số APK/AAB phát hành lên GitHub Releases khi đẩy tag `v*`.
- **Giải thích kỹ thuật chi tiết:** Cấu hình `concurrency` tự hủy các lượt chạy cũ nếu push liên tiếp; `be-flyway-verify` kiểm chứng cả fresh migration lẫn baseline-on-migrate giúp ngăn 100% lỗi lệch schema khi deploy; Fastlane dùng biến bí mật `ANDROID_KEYSTORE_BASE64` giải mã keystore ngay trên runner và xuất SHA-256 checksum nghiệm thu.
- **Minh chứng code:** `.github/workflows/ci.yml`, `.github/workflows/fastlane-android-release.yml`, `FE/fastlane/Fastfile`.

#### Q9.3. Khi deploy lên server thật (Production), các dịch vụ giao tiếp và cấu hình khác gì Local?
- **Trả lời ngắn gọn:** Chỉ cần thay biến môi trường (không sửa code): `SPRING_DATASOURCE_URL` trỏ DB production, `AI_SERVICE_URL=http://ai:8000` qua mạng Docker nội bộ, `EXPO_PUBLIC_API_URL` & `VITE_API_URL` trỏ domain HTTPS (`https://api.hourlink.vn/api`), và bổ sung domain production vào `SecurityConfig.corsConfigurationSource()`.
- **Giải thích kỹ thuật chi tiết:** Cần lưu ý reverse proxy (Nginx/Cloudflare) đứng trước BE phải tắt buffering cho đường dẫn SSE (`/api/notifications/stream`, `/api/ai-chat/stream` — BE đã gửi sẵn header `X-Accel-Buffering: no`) và cấp HTTPS để trình duyệt cho phép quyền Camera quét QR + Web Notification API.
- **Minh chứng code:** `BE/docker-compose.yml`, `BE/src/main/java/com/hourlink/config/SecurityConfig.java`, `FE/src/constants/Config.ts`.

---

### 10. Câu hỏi đào sâu vào source code

#### Q10.1. Nếu thay đổi một giá trị hoặc thêm một loại `NotificationType` mới, cần sửa những file nào và ảnh hưởng tới đâu?
- **Trả lời ngắn gọn:** Phải đồng bộ 4 điểm: enum BE `NotificationType.java`, nơi phát sự kiện gọi `NotificationService.createNotification(...)`, bản đồ icon/nhãn ở `FE/src/components/NotificationToast.tsx` & `FE/app/notifications.tsx`, và luật điều hướng ở `FE/src/utils/notificationNav.ts`.
- **Giải thích kỹ thuật chi tiết:** Cột `notification.type` lưu dạng `VARCHAR(60)` qua `NotificationTypeConverter`, nên thêm enum mới không cần `ALTER TABLE` enum MySQL. Nếu quên thêm vào `notificationNav.ts`, hàm vẫn có fallback an toàn về `/notifications` thay vì crash.
- **Minh chứng code:** `BE/src/main/java/com/hourlink/notification/enums/NotificationType.java`, `FE/src/utils/notificationNav.ts`, `FE/src/components/NotificationToast.tsx`.

#### Q10.2. Điều gì xảy ra nếu trong `SyncManager` (Offline-First), app bị người dùng vuốt tắt giữa lúc đang đồng bộ 1 thao tác offline?
- **Trả lời ngắn gọn:** Thao tác đó sẽ kẹt ở trạng thái `SYNCING` trong SQLite. Ngay đầu hàm `syncPendingActions()`, hệ thống luôn gọi `resetStaleSyncingActions()` để đưa toàn bộ bản ghi `SYNCING` về lại `PENDING` trước khi đọc hàng đợi.
- **Giải thích kỹ thuật chi tiết:** Nhờ khóa cờ `this.isSyncing`, `resetStaleSyncingActions()` chỉ chạy khi chắc chắn không có vòng đồng bộ nào đang hoạt động. Khi gọi API thất bại, `resolveSyncOutcome()` trong `queuePolicy.ts` phân biệt lỗi mất mạng (giữ `PENDING` + `stopSync = true` để bảo toàn thứ tự FIFO) với lỗi nghiệp vụ `4xx` (đánh dấu `FAILED` để không chặn các thao tác phía sau).
- **Minh chứng code:** `FE/src/offline/syncManager.ts`, `FE/src/offline/database.ts`, `FE/src/offline/queuePolicy.ts`.

#### Q10.3. Tại sao trong `ScheduleOverlapService.java` và `AI/schedule_scoring.py` lại phải cẩn thận khi dùng regex nhận diện thứ trong tuần bằng tiếng Việt?
- **Trả lời ngắn gọn:** Nếu tách từ tiếng Anh `\bthu\b` (Thursday) trên chuỗi tiếng Việt đã bỏ dấu như `"thu 7"` (Thứ 7), regex sẽ khớp nhầm chữ `"thu"` và cộng thêm Thứ 5 vào mọi ngày trong tuần.
- **Giải thích kỹ thuật chi tiết:** Trong quá trình kiểm thử thực tế (14 unittest Python + JUnit BE), đội phát triển đã chuẩn hóa regex nhận diện thứ tiếng Việt (`thu 2..7`, `t2..t7`, `chu nhat`, `cn`) và chỉ nhận tiếng Anh tường minh (`thursday|thurs`), tránh khớp sai lịch rảnh khi tính điểm 20% schedule overlap.
- **Minh chứng code:** `AI/schedule_scoring.py`, `AI/test_schedule_scoring.py`, `BE/src/main/java/com/hourlink/aimatching/service/ScheduleOverlapService.java`.
