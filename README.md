# 🕐 HourLink — Nền tảng Trao đổi Kỹ năng Thời gian

> **Đồ án Tốt nghiệp Đại học (Capstone Project)**  
> Hệ sinh thái kết nối người cần học kỹ năng và người chia sẻ kiến thức theo mô hình **Time Credit Exchange** (1 giờ hỗ trợ = 1.0 Time Credit, không dùng tiền mặt), gồm **App Mobile & Web (Expo)**, **Cổng Quản trị (React + Vite)**, **Backend REST/SSE (Spring Boot 3)** và **AI Microservice (FastAPI)**.

---

## 📋 Mục lục

- [Giới thiệu](#-giới-thiệu)
- [Kiến trúc hệ thống](#-kiến-trúc-hệ-thống)
- [Tính năng chính](#-tính-năng-chính)
- [Công nghệ sử dụng](#-công-nghệ-sử-dụng)
- [Yêu cầu hệ thống](#-yêu-cầu-hệ-thống)
- [Hướng dẫn cài đặt & Chạy](#-hướng-dẫn-cài-đặt--chạy)
- [Cấu trúc dự án](#-cấu-trúc-dự-án)
- [Hệ sinh thái AI 3 tầng](#-hệ-sinh-thái-ai-3-tầng)
- [Database Migration (Flyway)](#-database-migration-flyway)
- [Kiểm thử Tự động & CI/CD](#-kiểm-thử-tự-động--cicd)
- [Tài liệu tham khảo](#-tài-liệu-tham-khảo)

---

## 🎯 Giới thiệu

**HourLink** giải quyết bài toán tiếp cận tri thức bình đẳng bằng ngân hàng thời gian (Time Banking):
- Đăng yêu cầu hỗ trợ kỹ năng hoặc chia sẻ kỹ năng cá nhân, AI tự phân loại 8 danh mục và gợi ý Mentor theo độ khớp ngữ nghĩa, lịch rảnh thật và uy tín.
- Bảo vệ giao dịch công bằng bằng cơ chế **Time Credit Escrow** (tạm giữ & giải phóng nguyên tử), xác thực buổi học 2 chiều qua **QR / OTP** và phân xử tranh chấp (`DISPUTED`).
- Tích hợp **Trợ lý AI Cá nhân hóa nổi (Messenger-style)**, **AI Co-pilot chấm bài tập theo barem**, **Offline-First SQLite + On-Device Local AI**, **Thông báo nổi thời gian thực (SSE)** và **Admin Ops Suite**.

Tài liệu chi tiết dành cho Developer & Bảo vệ đồ án:
- 📘 [`PROJECT_TECHNICAL_DOCUMENTATION.md`](./PROJECT_TECHNICAL_DOCUMENTATION.md) — Đặc tả kỹ thuật toàn diện (kiến trúc, 43 bảng ERD, API, 10 luồng nghiệp vụ Sequence Diagram, 30 câu hỏi vấn đáp).
- 🎬 [`docs/DEMO_PLAYBOOK.md`](./docs/DEMO_PLAYBOOK.md) — Kịch bản Demo 5 phút & hướng dẫn nạp dữ liệu mẫu.
- 📦 [`docs/CICD_FASTLANE_GUIDE.md`](./docs/CICD_FASTLANE_GUIDE.md) — Hướng dẫn CI/CD & ký số phát hành Android APK.

---

## 🏗️ Kiến trúc hệ thống

```
┌──────────────────────────────────┐   ┌───────────────────────────────────┐
│   MOBILE & WEB CLIENT (FE/)      │   │    ADMIN OPS PORTAL (ADMIN/)      │
│   Expo SDK 58 · RN 0.88 · TS 6   │   │    React 19 · Vite 6 · TS 5.9     │
│   Clean Architecture 3 lớp       │   │    12 trang quản trị · Recharts   │
│   Offline-First SQLite (11 bảng) │   │    Tailwind CSS 4 · TanStack      │
│   On-Device Local AI · Dark Mode │   │    Audit Logs CSV · SSE Broadcast │
└────────────────┬─────────────────┘   └─────────────────┬─────────────────┘
                 │ REST / SSE (JWT)                      │ REST (JWT ROLE_ADMIN)
                 └──────────────────┬────────────────────┘
                                    ▼
                 ┌─────────────────────────────────────────┐
                 │     BACKEND API (BE/ — Port 8085/api)   │
                 │  Java 21 · Spring Boot 3.2.5 · Flyway   │
                 │  21 domain modules · 43 Entities/Tables │
                 │  Rate Limit · Actuator · SSE Realtime   │
                 └──┬───────────────┬───────────────────┬──┘
                    │               │                   │
       ┌────────────▼───┐   ┌───────▼──────────┐   ┌────▼──────────────────┐
       │ MySQL 8.0.40   │   │ AI Microservice  │   │ Dịch vụ bên ngoài     │
       │ Port 3308      │   │ FastAPI :8000    │   │ • Google Gemini API   │
       │ (Docker)       │   │ (hourlink_ai)    │   │ • Firebase Auth / RT  │
       │ phpMyAdmin     │   │ TF-IDF + MiniLM  │   │ • Cloudinary CDN      │
       │ Port 8081      │   │ Schedule Scoring │   │ • Gmail SMTP · Jitsi  │
       └────────────────┘   └──────────────────┘   │ • Expo Push Service   │
                                                   └───────────────────────┘
```

---

## ✨ Tính năng chính

### 👤 Xác thực, Bảo mật & Hồ sơ
- Đăng ký / Đăng nhập bằng Email hoặc **Google & Apple ID (Firebase Auth BaaS)**, tự cấp ví **5.0 Time Credit** lần đầu.
- Xác thực Email & **Quên mật khẩu qua OTP Email**, tự động **thu hồi JWT cũ** khi đổi mật khẩu (`password_changed_at`).
- **Refresh Token Rotation** đồng bộ cho cả `FE/` và `ADMIN/`, giới hạn tần suất request (**Rate Limiting**) trên `/auth/*` và endpoint AI.
- Phân quyền RBAC 3 vai trò: **Cá nhân (`USER`)**, **Tổ chức (`ORGANIZATION`)**, **Quản trị viên (`ADMIN`)**.

### 🤖 Hệ sinh thái AI 3 tầng
- **Tầng 1 — Local ML Microservice (`AI/`):** Hybrid Ensemble Classifier 8 danh mục (~**81.76%** accuracy trên 6.471 mẫu) + **AI Matching MCDM** (**60%** ngữ nghĩa + **20%** trùng lịch rảnh thật từ `user_availability_slot` + **20%** uy tín) kèm Explainable AI.
- **Tầng 2 — Cloud LLM (Google Gemini, mặc định `gemini-3.5-flash-lite`):**
  - **Trợ lý AI Cá nhân hóa nổi kiểu Messenger** (`FloatingAiBubble` + `AiChatPanel`): stream token qua SSE, đọc dữ liệu thật Ví / Lịch / Bài tập / Mentor của chính người dùng kèm **Action Cards** mở nhanh 1 chạm (tách biệt lịch sử với trang `Cá nhân → FAQ → Trợ lý AI`).
  - **AI Co-pilot cho Bài tập:** Soạn đề & barem tự động, gợi ý điểm theo từng tiêu chí và nhận xét nháp (có **Graceful Fallback** sang rule-based khi API quá tải `503` hoặc mất mạng).
- **Tầng 3 — On-Device / Offline Local AI (`FE/src/ai/`):**
  - `onDeviceAi.ts`: Chấm chất lượng & phân loại ảnh minh chứng **0ms offline** (phát hiện ảnh mờ `LOW_RESOLUTION_WARNING`, Chứng chỉ `CERTIFICATE_DOCUMENT`, Ảnh hoạt động, Screenshot), phân loại kỹ năng offline khi đăng bài, lọc Khám phá cục bộ (`filterLocalSkills`) và **xếp hạng Mentor cục bộ** (`recommendHelpersOnDevice`) cho màn *AI gợi ý người hỗ trợ*.
  - `offlineAiConcierge.ts`: **Trợ lý AI cục bộ (Offline)** đọc trực tiếp dữ liệu thật từ SQLite/`localStorage` (Ví TC, 10 giao dịch gần nhất, Lịch hẹn, Bài tập, Yêu cầu, Mentor đã lưu) kèm Action Cards khi mất mạng hoặc BE lỗi `5xx`.

### 📅 Lịch hẹn, Chống trùng giờ & Phòng học 1-chạm
- Khai báo **Lịch rảnh theo tuần** (`user_availability_slot`) + **Double-Booking Conflict Guard** chống đặt trùng khung giờ 2 chiều.
- **Phòng học Online 1-chạm (Jitsi Meet)** không tốn phí.
- **Xuất Lịch biểu (Google Calendar / `.ics`)** tích hợp ngay trong Chi tiết lịch hẹn.
- **Đặt tiếp buổi học 1-chạm (Follow-up Booking)** cho buổi đã hoàn thành, liên kết chuỗi buổi học.
- **Xác thực buổi học 2 chiều bằng QR Code / OTP** trước khi giải phóng Time Credit.

### 💰 Ví Time Credit Escrow & Phân xử Tranh chấp (`DISPUTED`)
- Tạm giữ (**Escrow**) khi lịch hẹn được xác nhận và giải phóng nguyên tử bằng **Pessimistic Lock** chống chi tiêu lặp (double-spending).
- Mở tranh chấp buổi học và để Quản trị viên phân xử theo 3 phương án: **Hoàn 100% học viên (`REFUND_FULL`)**, **Trả cho Mentor (`RELEASE_TO_PROVIDER`)**, hoặc **Chia đôi Escrow (`SPLIT_ESCROW`)**.

### 📝 Bài tập, Barem chấm điểm & Tiến bộ học tập
- Mentor giao bài tập (tự soạn, 8 mẫu barem sẵn hoặc AI Co-pilot), học viên nộp văn bản/link/đa phương tiện (**PDF, DOCX, ZIP, Ảnh, Audio/Video ≤ 50MB**), xem trước tài liệu trực tiếp in-app.
- **Learning Analytics:** Biểu đồ tiến bộ điểm số, tỷ lệ hoàn thành & thống kê cho cả vai trò Học viên và Mentor.
- Job nhắc hạn nộp bài tự động kèm thông báo đẩy.

### 🗺️ Khám phá Bản đồ Khu vực & Cộng đồng
- **Bản đồ Khu vực (`ExploreRegionMap`):** OpenStreetMap/Leaflet không cần API key, làm mờ vị trí ~1km bảo vệ quyền riêng tư, kết hợp Modal Bộ lọc nâng cao (Hình thức, Thứ rảnh, Khu vực, Sắp xếp).
- **Hoạt động Cộng đồng:** Tổ chức/CLB đăng hoạt động, thành viên đăng ký, gửi ảnh minh chứng (qua On-Device AI kiểm tra chất lượng) và duyệt cộng `BONUS` TC.

### 🏆 Gamification & Thông báo Thời gian thực (SSE + Push)
- **Chuỗi thói quen (Streaks)**, **Nhiệm vụ tuần (Quests)** nhận thưởng +TC và **Bảng Vinh danh Cộng đồng** + Huy hiệu tiến hóa.
- **Realtime Floating Notifications (SSE):** Phủ đủ **30/30 `NotificationType`**, banner nổi heads-up (`NotificationToast`) dùng chung Portal trên Web & Mobile + Expo Push Notifications.

### 📱 Offline-First (`FE/src/offline/`)
- **11 bảng SQLite** (`hourlink.db`, chế độ WAL trên iOS/Android; tự ánh xạ `localStorage` qua `database.web.ts` trên Web).
- **Đọc ngoại tuyến:** Trang chủ (tự lọc đúng 1 lịch hẹn sắp tới gần nhất, loại bỏ lịch sử cũ), Lịch hẹn, Bài tập & chi tiết đề/điểm, Ví Time Credit (50 giao dịch), Thông báo, Khám phá Mentor (`cached_skills`, `cached_categories`), Yêu cầu hỗ trợ và kết quả AI gợi ý (`cached_ai_recommendations`).
- **Hàng đợi ghi tự đồng bộ (`offline_sync_queue`):** Đăng yêu cầu hỗ trợ (`CREATE_HELP_REQUEST`), Gửi lời mời (`SEND_INVITATION`) và Đánh giá buổi học (`RATING`) — tự động retry thông minh (`queuePolicy.ts`) khi mạng phục hồi.

### 🛡️ Cổng Quản trị Ops Suite (`ADMIN/` — 12 trang)
- Dashboard KPI & biểu đồ Recharts, Quản lý Người dùng & Chi tiết, Kiểm duyệt Kỹ năng, Báo cáo Vi phạm, Ví & **Đối soát tổng số dư (0 lệch)**, Lịch hẹn & **Phân xử Tranh chấp (`DISPUTED`)**, Bài tập, Cộng đồng, **Nhật ký kiểm toán (Audit Logs) + Xuất CSV**, **Phát Thông báo Toàn hệ thống (SSE + Expo Push)**.

### 🎓 Thực hành Kỹ năng mềm & Chứng nhận số (`HL-CERT-YYYY-XXXXXX`)
- Backend (`practice/` module) và màn hình [`CertificatesScreen.tsx`](./FE/src/screens/profile/CertificatesScreen.tsx) hỗ trợ quản lý chứng nhận đã đạt / đã cấp & tra cứu mã xác thực. *(Lưu ý: card giao bài `SoftSkillPracticeCard.tsx` hiện đang tạm tách khỏi màn Chi tiết lịch hẹn sau khi tích hợp module Bài tập nâng cao.)*

---

## 🛠️ Công nghệ sử dụng

### Frontend Mobile & Web (`FE/`)
| Công nghệ | Phiên bản | Mục đích |
|-----------|-----------|----------|
| React Native + Expo | SDK 58 (`0.88.1`) | Ứng dụng đa nền tảng iOS / Android / Web |
| Expo Router | `~58.0.31` | File-based Navigation (60 màn hình) |
| TypeScript | `~6.0.3` | Static type safety |
| Zustand + TanStack Query | `^4.5`, `^5.0` | State toàn cục & server state cache |
| Axios + `expo/fetch` | `^1.7` | REST client (refresh token) & SSE streaming |
| `expo-sqlite` + NetInfo | `~58.0.17`, `12.0.1` | Offline-First SQLite (11 bảng) & theo dõi mạng |
| Firebase SDK | `^12.16.0` | Social Auth & Chat realtime Firestore |
| React Native Paper / Reanimated 4 | `^5.15`, `4.7.1` | Material 3 UI & Dark/Light Mode |
| `expo-camera` / `expo-notifications` | `~58.0`, `~58.1` | Quét QR & thông báo cục bộ/đẩy |

### Admin Web Portal (`ADMIN/`)
| Công nghệ | Phiên bản | Mục đích |
|-----------|-----------|----------|
| React + Vite | `19.2.8`, `6.4.3` | SPA quản trị (code-splitting 12 trang) |
| TypeScript + oxlint | `~5.9.2`, `^0.16` | Kiểm tra kiểu tĩnh & lint tốc độ cao |
| Tailwind CSS + Lucide | `^4.3` (postcss), `^1.30` | Giao diện Ops Suite & Dark/Light |
| TanStack Query / Table + Recharts | `^5.101`, `^8.21`, `^3.10` | Bảng phân trang & biểu đồ thống kê |
| Zustand + Axios | `^5.0.14`, `^1.19` | Auth store & interceptor refresh token |

### Backend API (`BE/`)
| Công nghệ | Phiên bản | Mục đích |
|-----------|-----------|----------|
| Java + Spring Boot | `21`, `3.2.5` | REST & SSE API (21 domain modules) |
| Spring Security + Nimbus JOSE JWT | - | RBAC, Refresh Token Rotation, thu hồi token |
| Spring Data JPA + Hibernate | `6.4.4` | ORM, `Specification`, `ddl-auto: validate` |
| Flyway | `9.22.3` | Quản lý version database (`V1` → `V7`) |
| MySQL (Docker) | `8.0.40` | Cơ sở dữ liệu chính (43 bảng) |
| Spring Boot Actuator | - | Healthcheck `/api/actuator/health` |
| Firebase Admin / Cloudinary / SMTP | - | Push, Chat RT, Media CDN, gửi OTP Email |
| Springdoc OpenAPI | - | Swagger UI documentation |

### AI Microservice (`AI/`)
| Công nghệ | Phiên bản | Mục đích |
|-----------|-----------|----------|
| Python + FastAPI | `3.11`, `0.110.0` | Microservice AI (`hourlink_ai`, port `8000`) |
| Sentence-Transformers | `2.5.1` | Semantic embedding (`MiniLM-L12-v2`) |
| scikit-learn | `1.4.1` | TF-IDF (Word + Char) + Logistic Regression |
| Pandas / NumPy / Pydantic | - | Huấn luyện dataset & validation schema |

---

## 💻 Yêu cầu hệ thống

| Thành phần | Yêu cầu |
|------------|---------|
| Node.js | `>= 22.13.0` (LTS) |
| Java JDK | **21** |
| Python | `>= 3.11` (nếu chạy AI ngoài Docker) |
| Docker Desktop | Mới nhất |
| Expo Go (iOS / Android) | SDK 58 |

---

## 🚀 Hướng dẫn cài đặt & Chạy

### Bước 0 — Clone & chọn nhánh
```bash
git clone https://github.com/nguyenvanbaoub2005/hourlink.git
cd hourlink
git checkout develop
```

### Bước 1 — Cấu hình biến môi trường
- **Backend (`BE/.env`):** `DB_PORT` (mặc định `3308`), `DB_USERNAME`, `DB_PASSWORD`, `JWT_SIGNER_KEY`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `CLOUDINARY_*`, `GEMINI_API_KEY`, `GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`), `AI_SERVICE_URL` (local: `http://localhost:8000`, trong Docker: `http://ai:8000`).
- **Frontend (`FE/.env`):** `EXPO_PUBLIC_API_URL=http://<YOUR_LOCAL_IP>:8085/api` (trên Web dev chạy `localhost`, app tự gọi `http://localhost:8085/api`).
- **Admin (`ADMIN/.env`):** `VITE_API_URL=http://localhost:8085/api` (nếu cần ghi đè).

### Bước 2 — Khởi động MySQL, phpMyAdmin & AI Microservice bằng Docker Compose
```powershell
docker compose -f BE/docker-compose.yml up -d mysql_db phpmyadmin ai
```
> - phpMyAdmin: `http://localhost:8081` (`root` / `root`)
> - AI Healthcheck: `http://localhost:8000/health`

*(Hoặc chạy cả Backend trong Docker: `docker compose -f BE/docker-compose.yml up -d`)*

### Bước 3 — Khởi chạy Backend, Frontend & Admin Web

**Terminal 1 — Backend (Spring Boot, port `8085`):**
```powershell
cd BE
.\mvnw.cmd spring-boot:run
```

**Terminal 2 — Frontend Mobile / Web (Expo):**
```powershell
cd FE
npx expo start -c          # Quét QR bằng Expo Go
# hoặc chạy Web:
npm run web
```

**Terminal 3 — Admin Ops Portal (Vite):**
```powershell
cd ADMIN
npm run dev
```

### Bước 4 — Nạp dữ liệu Demo (tùy chọn, idempotent)
```powershell
.\scripts\seed-demo.ps1
```
Xem tài khoản demo & kịch bản trình bày 5 phút tại [`docs/DEMO_PLAYBOOK.md`](./docs/DEMO_PLAYBOOK.md).

---

## 📁 Cấu trúc dự án

```
hourlink/
├── FE/                                # React Native Expo App (iOS / Android / Web)
│   ├── app/                           # Expo Router (60 màn hình)
│   └── src/
│       ├── ai/                        # On-Device & Offline Local AI
│       │   ├── onDeviceAi.ts          # EdgeVision, Classifier, Matching & Filter
│       │   └── offlineAiConcierge.ts  # Trợ lý AI cục bộ đọc dữ liệu SQLite
│       ├── api/                       # REST clients + SSE streams (aichat, notificationStream)
│       ├── components/                # UI dùng chung (FloatingAiBubble, NotificationToast, ExploreRegionMap...)
│       ├── domain/ · data/ · di/      # Clean Architecture 3 lớp & DI Container
│       ├── offline/                   # Offline-First (database.ts, database.web.ts, syncManager.ts, queuePolicy.ts)
│       ├── screens/                   # 31 màn hình Presentation layer
│       ├── store/                     # Zustand stores (auth, wallet, notification, chat)
│       ├── theme/                     # Material 3 Dark/Light Mode
│       └── utils/                     # Helpers thuần & unit test
│
├── ADMIN/                             # Admin Ops Portal (React 19 + Vite 6)
│   └── src/{api,components,pages,store,types,utils}/   # 12 trang quản trị
│
├── BE/                                # Spring Boot 3.2.5 Backend (Java 21)
│   ├── docker-compose.yml             # Stack chung: mysql_db + phpmyadmin + app + ai
│   └── src/main/
│       ├── java/com/hourlink/         # 21 domain packages:
│       │   ├── admin/ aichat/ aimatching/ appointment/ assignment/ auth/ chat/
│       │   ├── common/ community/ config/ gamification/ helprequest/ invitation/
│       │   └── notification/ practice/ rating/ report/ security/ skill/ user/ wallet/
│       └── resources/db/migration/    # Flyway V1__..V7__*.sql (43 bảng)
│
├── AI/                                # FastAPI AI Matching Microservice
│   ├── main.py                        # /health, /predict-category, /recommend
│   ├── hybrid_classifier.py           # Hybrid TF-IDF + Sentence-Transformer
│   ├── schedule_scoring.py            # Điểm trùng lịch rảnh thật
│   ├── model_category.pkl             # Model huấn luyện sẵn (v3)
│   └── test_*.py                      # Unit tests (Python unittest)
│
├── scripts/seed-demo.ps1              # Master seed demo (idempotent)
├── docs/                              # DEMO_PLAYBOOK.md, CICD_FASTLANE_GUIDE.md
├── PROJECT_TECHNICAL_DOCUMENTATION.md # Đặc tả kỹ thuật toàn diện
└── .github/workflows/                 # ci.yml (5 job) & fastlane-android-release.yml
```

---

## 🤖 Hệ sinh thái AI 3 tầng

### 1. Local ML Service (`AI/` — Port `8000`)
- **Phân loại 8 danh mục (`POST /predict-category`):** Hybrid Ensemble (**40%** TF-IDF Word/Char n-gram + Logistic Regression, **60%** `MiniLM-L12-v2` Semantic Embedding + LR). Độ chính xác **81.76%** (5-Fold trên 6.471 mẫu, so với 69.77% TF-IDF thuần và 78.11% Semantic thuần).
- **Ghép đôi Mentor (`POST /recommend`):**
  $$\text{Match\%} = 60\% \times \text{Cosine Similarity} + 20\% \times \text{Trùng lịch rảnh} + 20\% \times \frac{\text{Rating}}{5}$$
  Kèm câu giải thích lý do phù hợp (Explainable AI).

### 2. Cloud LLM (`POST /api/ai-chat/stream` & AI Co-pilot)
- **Trợ lý AI Cá nhân hóa:** Gọi Google Gemini (`gemini-3.5-flash-lite`) stream qua SSE (`expo/fetch`), đính kèm ngữ cảnh thật từ DB và **Action Cards** 1 chạm.
- **AI Co-pilot Bài tập:** Sinh đề/barem và gợi ý chấm điểm; khi `GEMINI_API_KEY` trống hoặc Google trả `503`/`429`, BE tự fallback an toàn sang `hourlink-rule-copilot`.

### 3. On-Device / Offline Local AI (`FE/src/ai/`)
- **`onDeviceAi.ts`:** Chấm điểm & phân loại ảnh minh chứng (`15–99/100`), phân loại danh mục kỹ năng (`classifySkillOnDevice`), lọc danh sách Khám phá (`filterLocalSkills`) và xếp hạng Mentor (`recommendHelpersOnDevice`) ngay trên thiết bị.
- **`offlineAiConcierge.ts`:** Đọc trực tiếp cache SQLite/`localStorage` trả lời Ví TC, Lịch hẹn, Bài tập, Gợi ý Mentor & FAQ HourLink khi mất mạng hoặc lỗi máy chủ `5xx`.

---

## 🗄️ Database Migration (Flyway)

Cơ sở dữ liệu MySQL `8.0.40` quản lý version chặt chẽ với **7 migration** (**43 bảng**, Hibernate `ddl-auto: validate`):

| Version | File | Nội dung chính |
|---------|------|----------------|
| `V1` | `V1__baseline_schema.sql` | Schema gốc HourLink |
| `V2` | `V2__add_scheduler_and_query_indexes.sql` | Composite index cho scheduler & truy vấn |
| `V3` | `V3__user_availability_slots.sql` | Bảng lịch rảnh theo tuần `user_availability_slot` |
| `V4` | `V4__admin_ops_audit_and_broadcast.sql` | Bảng Audit Logs & Thông báo Toàn hệ thống |
| `V5` | `V5__user_verification_and_password_security.sql` | Xác thực email, OTP quên mật khẩu & thu hồi JWT |
| `V6` | `V6__dispute_resolution.sql` | Phân xử tranh chấp `DISPUTED` & giải phóng Escrow |
| `V7` | `V7__streaks_and_weekly_quests.sql` | Chuỗi thói quen (Streaks) & Nhiệm vụ tuần (Quests) |

```powershell
cd BE
.\mvnw.cmd flyway:info flyway:validate `
  "-Dflyway.url=jdbc:mysql://localhost:3308/hourlink_db?useSSL=false&allowPublicKeyRetrieval=true&characterEncoding=UTF-8" `
  "-Dflyway.user=root" "-Dflyway.password=root"
```

---

## 🧪 Kiểm thử Tự động & CI/CD

### Chạy kiểm thử tại máy local
```powershell
# Frontend (TypeScript + 24 suites / 142 Jest tests)
cd FE; npm run typecheck; npm test -- --watchAll=false

# Admin Web (oxlint + TypeScript + Vite build)
cd ADMIN; npm run lint; npm run build

# Backend (280 JUnit 5 tests)
cd BE; .\mvnw.cmd test

# AI Service (Python unittest)
cd AI; python -m unittest discover -s . -p "test_*.py" -v
```

### GitHub Actions (`.github/workflows/`)
| Workflow | Trigger | Chi tiết |
|----------|---------|----------|
| **`ci.yml`** | Push / PR vào `main`, `develop` | **5 job song song:** `fe-typecheck-and-test`, `admin-lint-and-build`, `be-test`, `be-flyway-verify` (MySQL `8.0.40` fresh + baseline-on-migrate), `ai-test` |
| **`fastlane-android-release.yml`** | Push tag `v*` hoặc chạy tay | Typecheck → `expo prebuild` → Fastlane build & ký số Keystore → tạo GitHub Release đính kèm `hourlink-release.apk` + SHA256 |

---

## 📚 Tài liệu tham khảo

- **Swagger UI (khi BE đang chạy):** `http://localhost:8085/api/swagger-ui.html`
- **Actuator Healthcheck:** `http://localhost:8085/api/actuator/health`
- **Đặc tả kỹ thuật dự án:** [`PROJECT_TECHNICAL_DOCUMENTATION.md`](./PROJECT_TECHNICAL_DOCUMENTATION.md)
- **Kịch bản Demo 5 phút:** [`docs/DEMO_PLAYBOOK.md`](./docs/DEMO_PLAYBOOK.md)
- **Hướng dẫn CI/CD & Fastlane:** [`docs/CICD_FASTLANE_GUIDE.md`](./docs/CICD_FASTLANE_GUIDE.md)

---

## 📝 License

Dự án được xây dựng phục vụ mục đích học thuật (Đồ án Tốt nghiệp Đại học).
