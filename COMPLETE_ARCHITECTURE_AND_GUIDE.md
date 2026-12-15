# SmartClass LMS — Complete Architecture, Design, Workflows, Algorithms & Run Guide

**Version:** 1.0.0  
**Stack:** Kotlin + Jetpack Compose + Hilt + Room + WorkManager (Android) · NestJS + TypeScript + TypeORM + PostgreSQL 16 + Socket.IO + Firebase Admin + Redis + MinIO + ClamAV (Backend)

---

## Table of Contents

1. [System Architecture & Tech Stack](#1-system-architecture--tech-stack)
2. [Complete Folder & Module Structure](#2-complete-folder--module-structure)
3. [UI / UX Design System & Security Architecture](#3-ui--ux-design-system--security-architecture)
4. [Database Design & Entity Relationships (45 Tables + 6 Room Entities)](#4-database-design--entity-relationships-45-tables--6-room-entities)
5. [End-to-End Workflows](#5-end-to-end-workflows)
6. [Core Algorithms & Security Primitives (Code-Verified)](#6-core-algorithms--security-primitives-code-verified)
7. [API & Real-Time Module Reference](#7-api--real-time-module-reference)
8. [Running Process, Requirements & Setup Guide](#8-running-process-requirements--setup-guide)

---

## 1. System Architecture & Tech Stack

```mermaid
flowchart TB
    subgraph Android["Android App (com.smartclass.lms — Min SDK 26 / Target SDK 34)"]
        UI["Jetpack Compose + Material 3 Screens<br/>(Splash, Welcome/Consent, Auth, Home, CreateClass,<br/>ClassDetail, Assignments, Grading, Exams, Offline, Admin)"]
        VM["Hilt ViewModels + StateFlow"]
        Repo["AuthRepository · LmsRepository<br/>FileDownloadHelper · SocketManager"]
        Local["Room DB (6 Entities)<br/>EncryptedSharedPreferences (AES-256)<br/>DataStore Preferences<br/>WorkManager (OfflineSyncWorker)"]
        SDK["Retrofit + OkHttp (JWT AuthInterceptor)<br/>Firebase Auth + FCM<br/>BiometricPrompt + FLAG_SECURE"]
        UI --> VM --> Repo
        Repo --> Local
        Repo --> SDK
    end

    subgraph Backend["NestJS Backend (http://localhost:3000/api/v1)"]
        GW["Global Security Middleware<br/>Helmet CSP · CORS · CookieParser<br/>ValidationPipe · ThrottlerGuard · AllExceptionsFilter"]
        Guards["JwtAuthGuard · RolesGuard · CourseAccessGuard"]
        Mods["21 Domain Modules<br/>(Auth, Users, Institutions, Classes, Enrollments, Stream,<br/>Assignments, Classwork, Submissions, Grading, Rubrics,<br/>Exams, Attendance, Timetable, Notifications, Analytics,<br/>Admin, Files, Search, Guardian, Integrations, Audit)"]
        WS["Authenticated Socket.IO Gateway<br/>(Namespace: /stream · JWT + Enrollment Verified)"]
        GW --> Guards --> Mods
        Mods --> WS
    end

    subgraph Infra["Docker / External Infrastructure"]
        PG[("PostgreSQL 16<br/>Port 5432 · 45 Tables")]
        RD[("Redis 7<br/>Port 6379")]
        MN[("MinIO / Private Disk<br/>Ports 9000 / 9001")]
        CL["ClamAV Antivirus<br/>Port 3310 (zINSTREAM)"]
        FB["Firebase Admin SDK<br/>(ID Token Verify + FCM Push)"]
    end

    SDK -- "HTTPS / REST JSON + Bearer JWT" --> GW
    SDK <-- "Socket.IO Events (/stream)" --> WS
    Mods --> PG
    Mods --> RD
    Mods --> MN
    Mods --> CL
    Mods --> FB
```

### Technology Summary

| Layer | Technologies Used | Purpose |
| :--- | :--- | :--- |
| **Android UI** | Kotlin, Jetpack Compose BOM, Material 3, Material Icons Extended, Navigation Compose | Google Classroom-grade UI, adaptive Material You theming, interactive flows |
| **DI & Concurrency** | Hilt (`hilt-android`, `hilt-work`), Kotlin Coroutines, `StateFlow` | Dependency injection & lifecycle-aware async pipelines |
| **Networking** | Retrofit, `kotlinx.serialization`, OkHttp (`AuthInterceptor`, logging), Socket.IO client | REST API calls, automatic bearer injection, real-time `/stream` events |
| **Local Storage** | Room SQLite (`SmartClassDatabase`), `EncryptedSharedPreferences` (`MasterKey` AES-256-GCM / AES-256-SIV), Jetpack DataStore | Offline cache/drafts, hardware-backed credential storage, UI flags |
| **Background Sync & Files** | WorkManager (`OfflineSyncWorker`), `FileProvider`, `MediaStore.Downloads` | Reliable offline turn-in sync and attachment/CSV Downloads + View/Share |
| **Auth & Push** | Firebase Auth (Email/Password, Google Sign-In, Phone OTP), Firebase Cloud Messaging, Android BiometricPrompt | Multi-provider authentication, biometric unlock, push delivery |
| **Backend API** | NestJS 12, TypeScript 5.9, TypeORM 1.1, Swagger (`@nestjs/swagger`), Helmet, `@nestjs/throttler`, `@nestjs/schedule` | Multi-tenant institution RBAC API, OpenAPI docs (`/docs`), rate limiting |
| **Data & Security Infra** | PostgreSQL 16, Redis 7 / BullMQ, MinIO / Private Storage, ClamAV, Argon2id (`argon2`), Node `crypto` | Persistent relational store, queues, malware-scanned uploads, crypto |
| **Testing** | JUnit4, MockK, Google Truth, `kotlinx-coroutines-test` (Android) · Vitest, Jest, Supertest (Backend) | Unit tests, RBAC/IDOR security acceptance suite |

---

## 2. Complete Folder & Module Structure

### Root Repository (`f:\Smart Class\SmartClass\`)

```text
SmartClass/
├── docker-compose.yml                  # PostgreSQL 16, Redis 7, MinIO, ClamAV containers
├── start-mobile-test.ps1               # Starts Postgres, optional seed, ADB tunnel + APK install, NestJS dev
├── scripts/
│   └── backup-and-restore-drill.ps1    # Automated PostgreSQL + private_storage backup + isolated restore drill
├── COMPLETE_ARCHITECTURE_AND_GUIDE.md  # This complete system specification
├── docs/                               # Earlier architecture & setup notes
├── backend/                            # NestJS REST + WebSocket API server
└── android/SmartClass/                 # Gradle multi-module Kotlin/Compose Android project
```

### Backend Structure (`SmartClass/backend/`)

```text
backend/
├── .env / .env.example                 # Server, DB, Redis, JWT, MinIO, SMTP, Firebase, ClamAV config
├── firebase-service-account.json       # Firebase Admin SDK credentials
├── package.json                        # NestJS 12, TypeORM, Argon2, Socket.IO, Firebase Admin, Vitest/Jest
├── private_storage/                    # UUID-keyed private file store
└── src/
    ├── main.ts                         # Helmet CSP, CORS, Global ValidationPipe, Swagger (/docs)
    ├── app.module.ts                   # Root module wiring Throttler, Schedule, TypeORM, all 20+ modules
    ├── config/
    │   ├── database.config.ts          # TypeORM Postgres configuration factory
    │   └── typeorm.config.ts           # CLI migration datasource config
    ├── common/
    │   ├── decorators/                 # @CurrentUser(), @Public(), @Roles(...)
    │   ├── filters/                    # AllExceptionsFilter
    │   ├── firebase/                   # firebase-admin.util.ts (verifyFirebaseIdToken + messaging)
    │   └── guards/                     # JwtAuthGuard, RolesGuard, CourseAccessGuard
    ├── database/
    │   ├── seed.ts                     # Standalone demo seed script (institution, users, DEMO101)
    │   ├── entities/ (44 files)        # TypeORM PostgreSQL entity definitions (+ timetable-slot.entity.ts)
    │   └── migrations/
    │       ├── 001_initial_schema.sql  # 46 PostgreSQL CREATE TABLE statements + indexes (fresh installs)
    │       ├── 002_enhancements_timetable_extensions.sql # Timetable slots, deadline extensions, DB column upgrades
    │       ├── 003_rls_and_institutional_features.sql # PostgreSQL RLS policies, tenant indexes, prerequisites & contentHistory
    │       └── 1700000000000-InitialSchema.ts
    ├── security/
    │   ├── security.module.ts          # Global E2EE transport security module
    │   ├── secure-channel.service.ts   # Ephemeral ECDH P-256 + HKDF-SHA256 + AES-256-GCM + HMAC-SHA256
    │   ├── secure-channel.controller.ts # GET /security/handshake & POST /security/session-key
    │   ├── secure-envelope.middleware.ts # Anti-replay verification & envelope decrypt/encrypt
    │   ├── acceptance-tests.spec.ts    # Multi-tenant & RBAC/IDOR verification suite (AT-01..AT-12)
    │   └── hardening-and-timetable.spec.ts # Key rotation, offline 409, timetable, ClamAV, E2EE & institutional tests
    └── modules/
        ├── admin/                      # Admin dashboard stats, institution user lifecycle (create/suspend/activate)
        ├── analytics/                  # Student performance metrics & per-class analytics
        ├── assignments/                # Topics, Assignments, Materials, Questions, Reuse Post, Content History, Bookmarks
        ├── attendance/                 # Attendance sessions & present/absent/late/excused records
        ├── audit/                      # Append-only security & academic audit log
        ├── auth/                       # Register, Login, Firebase SSO, Refresh rotation, Logout, MFA TOTP, Sessions
        ├── classes/                    # Class CRUD, class codes, course prerequisites, Student/Teacher dashboards
        ├── classwork/                  # Classwork orchestration module
        ├── enrollments/                # Class members, invitations, accept/decline, mute & bulk-mute, unenroll/remove
        ├── exams/                      # Question Bank, Timed Exams, Server-clock Attempts, Option Validation, Autosave, Auto-grade
        ├── files/                      # Magic-byte validation, ClamAV/EICAR scan, SHA-256 hashing, streaming download
        ├── grading/                    # Gradebook matrix, Weighted/Total Points calculation, CSV export, Comment Bank
        ├── guardian/                   # Consent requests/approval (`APPROVED`/`REVOKED`) + restricted student summaries
        ├── institutions/               # Departments, Academic Terms & Institutional Holidays management
        ├── integrations/               # Calendar event feed (merging assignments, exams, timetable & holidays) + LTI status
        ├── notifications/              # Notification center, per-category preferences, Quiet Hours, FCM push + SMTP email
        ├── rubrics/                    # Rubric + criteria + scoring levels builder/retrieval
        ├── search/                     # Global keyword search across classes, stream, classwork, users
        ├── stream/                     # Announcements, scheduling, pins, attachments, comments, authenticated Socket.IO gateway
        ├── submissions/                # Drafts, idempotent turn-in, optimistic version conflict (409), 9-state FSM, similarity
        ├── timetable/                  # Weekly class schedules, holiday/cancelled status, teacher & room conflict detection
        └── users/                      # Current user profile (/users/me), JSON academic export (/export), privacy deactivation (DELETE)
```

### Android Structure (`SmartClass/android/SmartClass/app/src/`)

```text
app/src/
├── main/
│   ├── AndroidManifest.xml             # POST_NOTIFICATIONS, USE_BIOMETRIC, allowBackup=false, FileProvider, FCM Service
│   ├── res/
│   │   ├── drawable/ic_launcher_foreground.xml   # Smartboard + Mentor/Student vector icon
│   │   ├── mipmap-anydpi-v26/ic_launcher.xml     # Adaptive icon binding background + foreground
│   │   ├── values/{colors.xml, strings.xml, themes.xml}
│   │   ├── values-ta/strings.xml       # Tamil (தமிழ்) localization resources
│   │   ├── values-night/themes.xml
│   │   └── xml/{data_extraction_rules.xml, file_paths.xml, network_security_config.xml}
│   └── java/com/smartclass/lms/
│       ├── SmartClassApp.kt            # @HiltAndroidApp + HiltWorkerFactory configuration
│       ├── MainActivity.kt             # Edge-to-edge, FLAG_SECURE observer, Splash crossfade, NavHost (21 routes)
│       ├── di/AppModule.kt             # OkHttp, Retrofit, Room DAOs, EncryptedSharedPreferences
│       ├── data/
│       │   ├── api/
│       │   │   ├── AuthInterceptor.kt  # Injects Bearer token & refreshes expired 401 tokens via pinned/E2EE client
│       │   │   ├── SecureChannelInterceptor.kt # HMAC-SHA256 signing + AES-256-GCM encrypted JSON envelopes
│       │   │   ├── SmartClassApi.kt    # Complete Retrofit REST interface (80+ endpoints)
│       │   │   └── dto/ApiDtos.kt      # kotlinx.serialization request/response models
│       │   ├── auth/FirebaseAuthClient.kt        # Email, Google Sign-In Intent, Phone OTP verification
│       │   ├── security/SecureTransportManager.kt # Ephemeral ECDH P-256 + HKDF-SHA256 + TLS/Cert Pinner
│       │   ├── db/
│       │   │   ├── SmartClassDatabase.kt         # Room DB v1 (6 tables)
│       │   │   ├── dao/SmartClassDaos.kt         # Course, Announcement, Classwork, SubmissionDraft, ExamDraft, Notification DAOs
│       │   │   └── entity/LocalEntities.kt
│       │   ├── local/
│       │   │   ├── AppPreferences.kt   # DataStore: darkTheme, termsAccepted, privacyScreenGuard, lastSync
│       │   │   └── SecureTokenStore.kt # Keystore AES-256 EncryptedSharedPreferences + multi-account switcher
│       │   └── repository/
│       │       ├── AuthRepository.kt   # Multi-account tokens + Firebase/local auth
│       │       └── LmsRepository.kt    # Offline-first sync, URI multipart upload, draft queuing
│       ├── util/
│       │   ├── BiometricHelper.kt      # Device credential / fingerprint prompt
│       │   ├── FileDownloadHelper.kt   # MediaStore Downloads + FileProvider Open/Share CSV & attachments
│       │   ├── OfflineSyncWorker.kt    # WorkManager exponential-backoff queued submission uploader
│       │   ├── SmartClassMessagingService.kt # Firebase Cloud Messaging notification receiver
│       │   └── SocketManager.kt        # Socket.IO /stream listener emitting course update events
│       └── presentation/
│           ├── theme/{Theme.kt, AdaptiveLayout.kt} # Google Workspace Light/Dark & Compact/Medium/Expanded breakpoints
│           ├── common/{SplashIntroScreen.kt, UiComponents.kt}
│           ├── auth/{AuthViewModel.kt, AuthScreens.kt, WelcomeAndLegalScreens.kt}
│           ├── home/{HomeViewModel.kt, HomeDashboardScreen.kt, CreateClassScreen.kt, OfflineAndArchivedScreens.kt}
│           ├── classdetail/{ClassDetailViewModel.kt, ClassDetailScreen.kt}
│           ├── classwork/AssignmentScreens.kt
│           ├── grading/GradingScreens.kt
│           ├── exam/ExamScreens.kt
│           ├── attendance/AttendanceScreen.kt
│           ├── calendar/CalendarAndTodoScreens.kt
│           ├── notification/NotificationScreens.kt
│           ├── analytics/AnalyticsScreen.kt
│           ├── search/SearchScreen.kt
│           ├── profile/ProfileAndClassSettingsScreens.kt
│           └── admin/AdminScreen.kt
└── test/java/com/smartclass/lms/
    └── MarkedFeaturesTests.kt          # ViewModel + Security + Offline + Grading unit tests
```

---

## 3. UI / UX Design System & Security Architecture

### Visual Design System (Google Classroom Material 3 Alignment)
- **Unified Brand Identity**: All user-facing screens, Android resources, launcher iconography, and documentation consistently present **SmartClass** branding (some legacy Compose helper symbol identifiers such as `ScholarisCard` / `LocalScholarisColors` remain internal to Kotlin source).
- **Brand Iconography**: Adaptive slate-navy (`#1E293B`) icon featuring a crisp white smartboard displaying a Google Blue (`#1A73E8`) book lesson play glyph, warm amber (`#FBBC04`) marker bar, and foreground mentor/student silhouettes (`#1A73E8` & `#137333`).
- **Color Palette (`Theme.kt`)**:
  - **Light Mode**: Soft Workspace wash `#F0F4F9` background, pure white `#FFFFFF` elevated cards (`2dp` elevation instead of wireframe borders), `#137333` Classroom Emerald primary, `#1A73E8` Google Blue secondary/active pills.
  - **Dark Mode**: Deep Material You slate `#111315` background, `#1E2023` card surfaces, `#81C995` emerald primary, `#A8C7FA` active container accents.
- **Course Card Artwork (`UiComponents.kt`)**: Deterministic per-course 6-theme banner gradients with layered vector waves and subject motifs (`CourseBannerArtwork`), plus custom Canvas illustrations for empty states (`StreamEmptyIllustration`, `ClassworkEmptyIllustration`, `PeopleEmptyIllustration`) and skeleton shimmers (`ShimmerClassCardList`).
- **Adaptive Screen Size Support (`AdaptiveLayout.kt`)**: Automatically adapts across `COMPACT` (`<600dp`: `ModalNavigationDrawer`, 1-col grid, bottom `NavigationBar`), `MEDIUM` (`600–839dp`: `NavigationRail`, 2-col grid, top `PrimaryTabRow`), and `EXPANDED` (`>=840dp`: `PermanentNavigationDrawer`, 2–3 col grid, two-pane onboarding, `840–1080dp` readable panes).
- **Launch & Navigation UX**:
  - Spring-animated `SplashIntroScreen` → Google Classroom-style `WelcomeOnboardingScreen` (`"Get started"` + Privacy & Terms dialogs) → `LoginScreen` (with Email/Phone segmented toggle, Google Sign-In, Biometric unlock) → `HomeDashboardScreen` (Notification rationale prompt, Adaptive Drawer/Rail + `+` FAB sheet for `Join class` / `Create class`) → `ClassDetailScreen` (`Stream`, `Classwork`, `People`, `Grades`). See [SMARTCLASS_DESIGN_AND_UI_PROMPT.md](file:///f:/Smart%20Class/SmartClass/docs/SMARTCLASS_DESIGN_AND_UI_PROMPT.md) for the complete prompt & artwork contract.

### Security & Privacy Layers
1. **Transport & API Hardening**: Helmet CSP headers, strict DTO `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), per-IP + per-route `ThrottlerGuard` (100 req/min default; 5 login attempts / 15 min).
2. **Multi-Tenant & Role Access Control**:
   - Every protected route requires a valid JWT (`JwtAuthGuard`), checked against institution isolation (`institutionId`) and role permissions (`@Roles` / `RolesGuard` + `CourseAccessGuard` verifying `Enrollment` membership).
   - `POST /classes` is restricted strictly to `TEACHER` and `ADMIN` roles.
3. **Android Device Privacy & Database Tenant Isolation**:
   - **Selective Screen Guard**: `MainActivity` defaults to `ScreenGuardMode.SENSITIVE_ONLY` (applying `FLAG_SECURE` automatically on authentication, registration, settings, admin console, and timed exam routes while allowing study-material screenshots), configurable to `ALWAYS` or `OFF` in Profile Settings.
   - **PostgreSQL Row-Level Security (`003_rls_and_institutional_features.sql`)**: Enables institution-scoped RLS policies (`app.institution_id` session setting) on `courses`, `timetable_slots`, and `audit_events`, alongside composite tenant lookup indexes.
   - `android:allowBackup="false"` prevents unencrypted ADB/cloud extraction of app state.
   - Tokens and multi-account sessions reside strictly in Android Keystore-backed `EncryptedSharedPreferences` (`AES256_SIV` keys + `AES256_GCM` values).

---

## 4. Database Design & Entity Relationships (45 Tables + 6 Room Entities)

### PostgreSQL Core Schema (`001_initial_schema.sql`)

```mermaid
erDiagram
    institutions ||--o{ departments : "has"
    institutions ||--o{ academic_terms : "defines"
    institutions ||--o{ users : "contains"
    institutions ||--o{ courses : "hosts"
    institutions ||--o{ audit_events : "logs"

    users ||--o{ user_roles : "assigned"
    users ||--o{ sessions : "authenticates"
    users ||--o| mfa_credentials : "protects"
    users ||--o{ enrollments : "joins"
    users ||--o{ fcm_tokens : "registers"

    courses ||--o{ enrollments : "contains"
    courses ||--o{ invitations : "issues"
    courses ||--o{ topics : "organizes"
    courses ||--o{ announcements : "publishes"
    courses ||--o{ assignments : "assigns"
    courses ||--o{ rubrics : "defines"
    courses ||--o{ grading_categories : "weights"
    courses ||--o{ questions : "banks"
    courses ||--o{ exams : "schedules"
    courses ||--o{ attendance_sessions : "tracks"

    topics ||--o{ assignments : "groups"
    rubrics ||--o{ rubric_criteria : "breaks down"
    rubric_criteria ||--o{ rubric_levels : "scores via"

    assignments ||--o{ submissions : "receives"
    assignments ||--o{ classwork_bookmarks : "saved by"
    submissions ||--o{ submission_versions : "snapshots"
    submissions ||--o| grades : "evaluated by"
    grades ||--o{ grade_history : "audits"
    grades ||--o{ rubric_scores : "details"

    exams ||--o{ exam_questions : "links"
    questions ||--o{ exam_questions : "included in"
    questions ||--o{ question_options : "offers"
    exams ||--o{ exam_attempts : "taken via"
    exam_attempts ||--o{ exam_answers : "records"
```

### Complete 45-Table Inventory by Domain

| Domain | PostgreSQL Tables (`001_initial_schema.sql`) |
| :--- | :--- |
| **Tenancy & Org** | `institutions`, `departments`, `academic_terms` |
| **Identity & Security** | `users`, `user_roles`, `sessions`, `mfa_credentials`, `password_reset_tokens`, `guardian_relationships` |
| **Classes & People** | `courses`, `enrollments`, `invitations` |
| **Stream & Content** | `topics`, `announcements`, `announcement_attachments`, `comments`, `file_objects` |
| **Classwork & Grading** | `grading_categories`, `rubrics`, `rubric_criteria`, `rubric_levels`, `assignments`, `assignment_attachments`, `assignment_students`, `classwork_bookmarks` |
| **Submissions & Scores** | `submissions`, `submission_versions`, `submission_attachments`, `grades`, `grade_history`, `rubric_scores`, `comment_bank_entries` |
| **Examinations & Schedule** | `questions`, `question_options`, `exams`, `exam_questions`, `exam_attempts`, `exam_answers`, `timetable_slots` |
| **Attendance & Comms** | `attendance_sessions`, `attendance_records`, `notifications`, `notification_settings`, `fcm_tokens` |
| **Compliance & LTI** | `audit_events` *(append-only)*, `integration_connections` |

### Android Room Offline Cache (`SmartClassDatabase`, v2)
1. `courses` (`CourseEntity`) — cached active classes for instant home feed rendering offline.
2. `announcements` (`AnnouncementEntity`) — per-course cached stream posts + serialized comments JSON.
3. `classwork` (`ClassworkEntity`) — cached assignments, due dates, bookmark & submission status.
4. `submission_drafts` (`SubmissionDraftEntity`) — queued offline turn-in text, attachment URIs, `idempotencyKey`, and `syncStatus` (`PENDING_SYNC` / `SYNCING` / `SYNCED` / `FAILED`).
5. `exam_drafts` (`ExamDraftEntity`) — local resilience copy of in-progress exam answers.
6. `notifications` (`NotificationEntity`) — cached notification feed + unread counter flow.

---

## 5. End-to-End Workflows

### A. First-Launch Onboarding, Auth & Multi-Account Switching
1. **Splash → Legal Consent**: Cold start plays `SplashIntroScreen` (`~1.0s` spring pop), then checks `AppPreferences.termsAccepted`. First launch stops at `WelcomeOnboardingScreen` until user taps **Get started** (recording Terms & Privacy acceptance).
2. **Authentication**:
   - **Email/Password**: Uses Firebase Auth (`signInWithEmailAndPassword` → `POST /auth/firebase`) when `google-services.json` is configured, falling back to `POST /auth/login` otherwise.
   - **Google / Phone OTP**: Google Sign-In Intent or Firebase Phone OTP exchanges Firebase ID tokens on `/auth/firebase`. If user is new in SmartClass, prompts for Institution Slug + Role (`STUDENT`/`GUARDIAN`).
   - **TOTP MFA + Biometric**: Handles `MfaRequired` 6-digit authenticator challenge and optional `BiometricPrompt` quick unlock.
3. **Non-Destructive Multi-Account**: `SecureTokenStore` retains a list of `StoredAccountSession` objects (`saved_accounts`). Tapping **Add another account** enters `isAddingAccount = true` without revoking the previous token, allowing seamless switching inside **"Choose an account"**.

### B. Class Creation, Joining, Archiving & Invitations
1. **Create Class**: User taps `+` FAB → **Create class** → `"Using SmartClass at a school with students?"` confirmation dialog.
   - **Teacher / Admin**: Proceeds to `CreateClassScreen` (`Class name (required)`, `Section`, `Room`, `Subject`, `Level(s)`) → `POST /classes` generates a unique alphanumeric `classCode`, enrolls creator as `TEACHER`, and navigates directly into `class/{createdId}`.
   - **Student**: Notice explains Teacher/Admin role requirement cleanly without faking creation.
2. **Join & Invitations**:
   - Students enter a `classCode` (`POST /classes/join`), or accept/decline pending email invitations surfaced automatically on the home feed (`GET /invitations/mine`, `POST /invitations/accept`, `POST /invitations/{id}/decline`).
3. **Archive & Unenroll**:
   - Teachers can **Archive class** from the Home card menu or `ClassDetailScreen` overflow menu, and restore archived courses anytime from Drawer → **Archived classes**.
   - Students can **Unenroll** cleanly (`DELETE /classes/{courseId}/members/{myUserId}`).

### C. Assignment Lifecycle & Authoritative Submission State Machine

```mermaid
stateDiagram-v2
    [*] --> ASSIGNED : Teacher publishes assignment
    ASSIGNED --> IN_PROGRESS : Student saves draft
    ASSIGNED --> MISSING : Due date passes unsubmitted
    ASSIGNED --> SUBMITTED : Student turns in
    IN_PROGRESS --> SUBMITTED : Student turns in
    MISSING --> SUBMITTED : Late turn-in (if allowed)
    SUBMITTED --> TO_REVIEW : Teacher opens for review
    SUBMITTED --> RECLAIMED : Student unsubmits
    RECLAIMED --> IN_PROGRESS : Student edits work
    RECLAIMED --> SUBMITTED : Student turns in again
    SUBMITTED --> GRADED : Teacher enters score
    TO_REVIEW --> GRADED : Teacher enters score
    GRADED --> RETURNED : Teacher returns work
    SUBMITTED --> RETURNED : Return without grade
    RETURNED --> RESUBMITTED : Student resubmits
    RESUBMITTED --> TO_REVIEW
    RESUBMITTED --> GRADED
    RESUBMITTED --> RETURNED
```

- **Assignment Creation & Editing**: Teachers create `ASSIGNMENT`, `QUIZ` (with optional linked `Exam`), `QUESTION` (`Short answer` or custom `Multiple choice` options), `MATERIAL`, `Reuse post`, or `Topic`, attach files, build/select a **Rubric**, target specific students, pick native dates, schedule future publishing (`SCHEDULED`), or **Edit** existing assignments via `PATCH /classes/{courseId}/assignments/{aid}`.
- **Offline Turn-In & Sync**: If network fails on turn-in, `LmsRepository` persists a `SubmissionDraftEntity` in Room with a `UUID` `idempotencyKey` and schedules `OfflineSyncWorker`. View queued/downloaded files anytime from Drawer → **Offline files**.

### D. Real-Time Class Stream
- Opening a class connects `SocketManager` to WebSocket namespace `/stream` and emits `joinCourse`.
- New posts, edits, pins, and comments broadcast back (`emitCourseEvent`) to trigger live `refreshStreamOnly`.
- **Stream Actions**: Teachers use **`New announcement`** or **`Repost`** (re-opening previous posts), attach files (clickable to download via `FileDownloadHelper`), toggle Pin/Important, and respond via collapsible `"Add class comment"`.

---

## 6. Core Algorithms & Security Primitives (Code-Verified)

### 1. Password Hashing & Cryptography (`AuthService`)
- **Passwords**: **Argon2id** (`type: argon2.argon2id`), memory cost `65536 KiB` (64 MB), time cost `3` iterations, parallelism `4` lanes.
- **MFA Secret Encryption at Rest**: **AES-256-GCM** using a dedicated `MFA_ENCRYPTION_KEY` (independent from `JWT_ACCESS_SECRET`; enforced in production), `12-byte` random IV, and `16-byte` authentication tag stored as `[IV | AuthTag | Ciphertext]`, with zero-downtime key rotation fallback via `MFA_ENCRYPTION_KEY_PREV`.
- **TOTP Verification (RFC 6238-style)**: `HMAC-SHA1` over `floor(epochSeconds / 30)` across a ±1 window (`[-1, 0, +1]` time steps), `mod 10^6`, compared using constant-time `crypto.timingSafeEqual`.
- **Refresh Token Rotation & Theft Detection**: SHA-256 hashed refresh tokens stored in `sessions`; each refresh validates hash + revocation/expiry and rotates the token. Replaying an already-revoked refresh token revokes **all** active sessions for that user and logs `REFRESH_TOKEN_REUSE_DETECTED`.
- **Single-Source Auth Authority**: Firebase handles optional provider verification (Google Sign-In / Phone OTP / Email), while NestJS verifies ID tokens, enforces institution status, issues/rotates app JWTs, and restricts self-registration to `STUDENT` / `GUARDIAN` roles.
- **End-to-End Encrypted Client-Server Channel (`SecureTransportManager` ↔ `SecureChannelService`)**: Ephemeral **ECDH `secp256r1` (P-256)** handshake (`GET /security/handshake`, `POST /security/session-key`) paired with **RFC 5869 HKDF-SHA256** (`info = "SmartClass-E2EE-v1"`) to derive distinct 256-bit `AES-256-GCM` payload keys and `HMAC-SHA256` request-signing keys, enforcing ±5-minute anti-replay timestamps, per-session unique nonces, encrypted JSON request/response envelopes (`SecureEnvelopeMiddleware` / `SecureChannelInterceptor`), `ConnectionSpec.RESTRICTED_TLS` (TLS 1.3 / 1.2), and optional `OkHttp CertificatePinner` (`SMARTCLASS_CERT_PIN_HOST` / `SMARTCLASS_CERT_PIN_SHA256`).

### 2. Grade Calculation Engine (`gradebook.util.ts`)
Evaluated by `computeStudentCourseGrade`:
1. Excludes items with `possiblePoints <= 0`, `isExcused == true`, or ungraded (`earnedPoints == null`) **unless** `missingPolicy === EXPLICIT_ZERO_BY_TEACHER` and `submissionStatus === MISSING`.
2. **Mode `NO_OVERALL_GRADE`**: Returns `overallPercentage = null`.
3. **Mode `TOTAL_POINTS`** (or zero configured categories):
   $$\text{Overall \%} = \text{round}_2\!\left(\frac{\sum \text{earnedPoints}}{\sum \text{possiblePoints}} \times 100\right)$$
4. **Mode `WEIGHTED_CATEGORIES`**: Normalizes across only those categories containing at least one graded/applicable item (`activeWeightSum > 0`):
   $$\text{CatAvg}_c = \frac{\sum_{i \in c} \text{earned}_i}{\sum_{i \in c} \text{possible}_i} \times 100, \qquad \text{Overall \%} = \frac{\sum_{c} \left(\text{CatAvg}_c \times \frac{w_c}{100}\right)}{activeWeightSum / 100}$$

### 3. Advisory Text Similarity Engine (`similarity.util.ts`)
Purely advisory (never triggers automated academic penalties):
1. **Tokenization (`normalizeAndTokenize`)**: Lowercase, strip non-`[a-z0-9\s]`, split on whitespace, filter `length > 1`.
2. **3-Gram Jaccard Similarity (`nGramJaccardSimilarity`)**: Builds word trigrams ($n=3$) and computes $|A \cap B| / |A \cup B|$.
3. **TF-IDF Cosine Similarity (`tfidfCosineSimilarity`)**: Smooth IDF across target + peer corpus:
   $$\text{idf}(t) = \ln\!\left(\frac{N + 1}{\text{df}(t) + 1}\right) + 1$$
   Vectorizes normalized term frequency $\times \text{idf}(t)$ and returns $\frac{\vec{A} \cdot \vec{B}}{\|\vec{A}\|\|\vec{B}\|}$.
4. **MinHash Shingling (`minHashSimilarity`)**: Generates `32`-element signature using `FNV-1a` 32-bit hashing (`offset = 0x811c9dc5 ^ seed`, prime `0x01000193`) over 3-word shingles (`numHashes = 32`, `shingleSize = 3`).
5. **Combined Score**: Mean of `(nGramJaccard + tfidfCosine + minHash) / 3` converted to percentage (`0.00%–100.00%`), sorted descending.

### 4. Timed Exam Randomization, Option Validation & Crash Recovery (`exams.service.ts` & `ExamScreens.kt`)
- **Fisher-Yates Shuffle (`shuffleArray`)**: $O(n)$ unbiased in-place permutation for both `questionOrder` (per attempt) and `options` when `randomizeQuestions` / `randomizeOptions` flags are enabled.
- **Authoritative Server Clock & Option Integrity**: Computes `effectiveDeadline = min(startedAt + durationMinutes * 60s, exam.endsAt)` entirely from server time; strips `isCorrect` before returning questions to students; validates inside `autosaveAnswer` that both `questionId` belongs to the exam and every `selectedOptions` ID belongs to that question (`400 BadRequestException`); enforces a strict `15s` network grace buffer on answer autosave and logs `EXAM_STARTED` / `EXAM_RESULTS_RELEASED` audit events.
- **Room Crash Recovery (`ExamDraftDao`)**: `ExamViewModel` persists active answers locally to Room (`ExamDraftEntity` with `LOCAL` → `SYNCED` sync states) on every change so unsynced responses recover cleanly after unexpected app termination.

### 5. Malware, Integrity & Envelope-Encrypted Cloud Firestore Media Storage (`files.service.ts` & `FileDownloadHelper.kt`)
- **Extension Allowlist & Executable Block**: Rejects `.exe`, `.bat`, `.cmd`, `.sh`, `.ps1`, `.vbs`, `.js`, `.msi`, `.dll`, `.apk`.
- **Magic-Byte Inspection (`inspectMagicBytes`)**: Reads first 12 bytes (`%PDF-`, PNG `89 50 4E 47`, JPEG `FF D8 FF`, WEBP/WAVE `RIFF`, MP3 `ID3`/MPEG sync, OGG `OggS`, MP4/M4A/MOV `ftyp`, WebM `1A 45 DF A3`, OOXML/ZIP `50 4B 03 04`, binary NUL scan on text/CSV) rather than trusting client MIME headers.
- **Malware Scan & Quota**: Checks EICAR test signature + streams bytes over TCP (`zINSTREAM` chunk protocol, 5s timeout) to ClamAV daemon when `CLAMAV_ENABLED=true`. Quarantines uploads when `CLAMAV_FAIL_CLOSED=true` (or in `production`) if ClamAV is unreachable, enforces `MAX_INSTITUTION_QUOTA_BYTES`, and logs `MALWARE_UPLOAD_BLOCKED`.
- **Per-File Envelope Encryption & Cloud Firestore Chunks**: Generates a unique random 256-bit **DEK** per uploaded file, wraps it using independent `FILE_ENCRYPTION_KEY` (`AES-256-GCM`, supporting zero-downtime `FILE_ENCRYPTION_KEY_PREV` rotation), and encrypts media payloads in `512 KiB` chunks with per-chunk random IVs, auth tags, and AAD (`chunk:<institutionId>:<fileId>:<index>:<sha256>`) into **Cloud Firestore** (`institutions/{institutionId}/media/{fileId}/chunks/*`) when `<= FIRESTORE_MEDIA_MAX_BYTES` (`10 MiB` default), with an encrypted `SCENC1` `.enc` vault fallback for larger videos or offline dev (zero plaintext ever stored on disk).
- **Integrity**: Persists `SHA-256` digest per uploaded file (`file_objects.sha256_hash`) and re-verifies `SHA-256` + GCM tags on every authorized download before streaming back via `FilesController`.
- **Android Downloads (`FileDownloadHelper`)**: Streams authenticated downloads into `MediaStore.Downloads` (`Downloads/SmartClass`) + `cacheDir/downloads` and opens via `FileProvider` (`ACTION_VIEW` / CSV `ACTION_SEND`).

### 6. Offline Sync Backoff & Conflict Resolution (`OfflineSyncWorker.kt` & `SubmissionsService`)
- Requires `NetworkType.CONNECTED` and enqueues unique work (`ExistingWorkPolicy.REPLACE`) with `BackoffPolicy.EXPONENTIAL` starting at `15 seconds`.
- **Optimistic Concurrency & Conflict Detection**: Room stores `baseSubmissionVersion` and `baseAssignmentUpdatedAt` per draft; `SubmissionsService` verifies `@VersionColumn() version` and `assignment.updatedAt` before saving drafts or turning in, returning HTTP `409 Conflict` (terminal `CONFLICT` status in Room) so stale local drafts never silently overwrite newer server edits.
- **Selective Privacy Screen Guard**: `MainActivity` defaults to `ScreenGuardMode.SENSITIVE_ONLY` (applying `FLAG_SECURE` on login, registration, settings, admin console, and timed exam routes while allowing normal screenshots of study materials and stream posts), configurable in Profile Settings.

### 7. Timetable Conflict Detection, Institutional Workflows, Accessibility & Localization
- **Timetable & Academic Holidays (`TimetableService` & `InstitutionsService`)**: Rejects overlapping `[startTime, endTime)` schedules on the same `dayOfWeek` and `institutionId` when either the `teacherId` or non-empty `room` collides (`409 ConflictException`), supports `CANCELLED` / `RESCHEDULED` notices, and merges institutional `HOLIDAY` calendar entries into `GET /calendar/events`.
- **Course Prerequisites & Content Version History**: Courses store `prerequisiteCourseIds` enforced during `joinByCode` (`403 ForbiddenException` if missing required enrollment); editing assignments/materials in `updateAssignment` appends versioned snapshots into `contentHistory` (`GET /classes/:courseId/assignments/:aid/history` rendered in Android's `Version history` dialog).
- **Bulk Student Moderation, Guardian Consent & Data Portability**: Teachers can mute/unmute all students at once (`POST /classes/:courseId/members/bulk-mute` in `PeopleTab`); guardians submit `POST /guardian/request` and students/admins explicitly approve or revoke via `POST /guardian/relationships/:id/consent` inside Profile Settings; users can export all academic records as JSON (`GET /users/me/export`) or deactivate & scrub PII while revoking active sessions (`DELETE /users/me`).
- **Deadline Extensions & Email Fallback**: Teachers can grant individual student `extendedDueAt` overrides from `TeacherGradingScreen`; `NotificationsService` dispatches SMTP emails via `nodemailer` for enabled categories and password resets when SMTP is configured.
- **Accessibility & Localization**: Android supports `fontScale` (`0.85x–1.50x`), `highContrast` theme tokens, explicit icon `contentDescription` labels, and live English (`en`) / Tamil (`values-ta`, `தமிழ்`) language switching.

---

## 7. API & Real-Time Module Reference

- **Base URL**: `http://localhost:3000/api/v1` (Swagger UI in dev: `http://localhost:3000/docs`)
- **WebSocket Gateway**: Namespace `/stream` (`joinCourse`, `leaveCourse`, broadcasts course update payloads)
- **Key Route Groups** (full definitions in [SmartClassApi.kt](file:///f:/Smart%20Class/SmartClass/android/SmartClass/app/src/main/java/com/smartclass/lms/data/api/SmartClassApi.kt)):
  - `auth/*`: `register`, `login`, `firebase`, `refresh`, `logout`, `forgot-password`, `reset-password`, `change-password`, `mfa/setup`, `mfa/verify`, `sessions`
  - `users/me` (`GET`, `PATCH`, `DELETE`, `GET /users/me/export`) · `security/{handshake,session-key}` · `dashboard/student` · `dashboard/teacher`
  - `classes/*`: `GET /classes?status=...`, `POST /classes`, `POST /classes/join`, `GET/PATCH/DELETE /classes/:id`, `POST /classes/:id/code/reset`
  - `invitations/*` & `classes/:courseId/members/*`: member lists, invite tokens, `invitations/mine`, accept/decline, mute, `bulk-mute`, remove/unenroll
  - `classes/:courseId/announcements/*`: stream list/filter, post, update, pin, delete, comments
  - `classes/:courseId/{topics,classwork,assignments,rubrics}`: topic CRUD, assignment create/patch/delete/reuse/history/bookmark/comments, rubrics
  - `classes/:courseId/assignments/:aid/{my-submission,submissions,turn-in,unsubmit}` & `submissions/:sid/{grade,return,comments,similarity}`
  - `classes/:courseId/{gradebook,grades/export,grading-settings,comment-bank}`
  - `classes/:courseId/{questions-bank,exams}` & `exams/:id/*`, `exam-attempts/:id/*`
  - `classes/:courseId/attendance-sessions/*` & `students/me/attendance-summary`
  - `notifications*`, `notification-settings`, `fcm/register-token`, `calendar/events`, `analytics/*`, `search`, `files/{upload,:id/download}`, `admin/*`, `institutions/*` (including `holidays`), `audit-events`, `guardian/{link,request,my-requests,relationships/:id/consent,progress-summary}`, `timetable/*`, `integrations`

---

## 8. Running Process, Requirements & Setup Guide

### System Prerequisites
- **Backend**: Node.js `v22+ LTS` (npm `10+`), Docker Desktop *(or standalone PostgreSQL 16 + optional Redis 7, MinIO, ClamAV)*.
- **Android**: JDK 17 (or Android Studio Ladybug+), Android SDK Platform 34 (`compileSdk = 34`, `minSdk = 26`), USB Debugging enabled device or Android Emulator.
- **Firebase (Optional for live Google Sign-In / Phone OTP / FCM)**:
  - `backend/firebase-service-account.json`
  - `android/SmartClass/app/google-services.json`

### Step 1: Start Infrastructure (PostgreSQL, Redis, MinIO, ClamAV)
From `f:\Smart Class\SmartClass`:
```powershell
docker compose up -d
```
If using a local PostgreSQL instance without Docker, create `smartclass_db` and initialize schema & migrations:
```powershell
psql -U smartclass_app -d smartclass_db -f backend/src/database/migrations/001_initial_schema.sql
psql -U smartclass_app -d smartclass_db -f backend/src/database/migrations/002_enhancements_timetable_extensions.sql
psql -U smartclass_app -d smartclass_db -f backend/src/database/migrations/003_rls_and_institutional_features.sql
```

### Step 2: Configure & Run the Backend Server
From `f:\Smart Class\SmartClass\backend`:
1. Copy `.env.example` to `.env` and populate strong values for `DB_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET` (32+ chars), `JWT_REFRESH_SECRET` (different 32+ chars), plus optional SMTP / ClamAV / Firebase settings.
2. Install dependencies, build, test, and start:
```powershell
npm install
npm run build
npm test
npm run start:dev
```
3. Optional demo seed (`DEMO101` course & test accounts):
```powershell
npx ts-node src/database/seed.ts
```
Verify Swagger API documentation at `http://localhost:3000/docs`.

### Step 3: Build & Run the Android App
From `f:\Smart Class\SmartClass\android\SmartClass`:
- **Build Debug APK & Run Unit Tests**:
```powershell
.\gradlew.bat --no-daemon assembleDebug testDebugUnitTest
```
- **Output APK**: `android/SmartClass/app/build/outputs/apk/debug/app-debug.apk`
- **Target Host Note**:
  - Physical device via USB uses `http://127.0.0.1:3000/api/v1/` paired with ADB port forwarding.
  - Android Emulator override: `.\gradlew.bat -PSMARTCLASS_HOST=10.0.2.2 assembleDebug`

### Step 4: One-Command USB Mobile Launch (Recommended)
From `f:\Smart Class\SmartClass`:
```powershell
.\start-mobile-test.ps1 -Seed
```
This script automatically verifies/starts PostgreSQL, optionally seeds demo data, runs `adb reverse tcp:3000 tcp:3000`, installs `app-debug.apk` onto your connected USB device, and launches the NestJS backend on port `3000`.

### Backup, Disaster Recovery & Online Deployment Notes
- **Automated Backup + Restore Drill**: Run `.\scripts\backup-and-restore-drill.ps1 -RunRestoreDrill` to dump PostgreSQL + `private_storage` uploads, generate `SHA256SUMS.txt`, restore into an isolated drill database, verify table count, and clean up.
- **Local Development vs Public Online Testing**: Local testing uses `http://127.0.0.1:3000` + `adb reverse tcp:3000 tcp:3000`. Production / mobile-data online testing requires deploying NestJS behind TLS/HTTPS with a public `API_BASE_URL` / `WS_BASE_URL`, hosted PostgreSQL + S3/MinIO object storage, `NODE_ENV=production`, and independent production secrets (`MFA_ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).
- **Implemented Security & Institutional Governance**: Includes PostgreSQL Row-Level Security (`003_rls_and_institutional_features.sql`), course prerequisite enforcement (`prerequisiteCourseIds`), bulk student mute/unmute, guardian minor-consent signoff workflow, assignment content version history (`contentHistory`), institutional holiday calendar events, and GDPR-style academic JSON export (`GET /users/me/export`) + account deactivation (`DELETE /users/me`).

### Latest Verified Build & Test Results
- **Backend (`npm run build && npm test`)**: **`7` test files, `42` tests passed** (Vitest + NestJS TypeScript build, covering AT-01..AT-12 security tests, gradebook math, text similarity, submission FSM, Firebase auth exchange, MFA key rotation, token reuse revocation, offline `409` conflict checks, timetable overlap rejection, ClamAV fail-closed quarantine, exam option validation, prerequisites, content history, guardian consent, privacy account deletion, ECDH-P256 + HKDF-SHA256 + AES-256-GCM + HMAC-SHA256 E2EE transport, prototype-pollution/NUL-byte/URL-scheme sanitization, path traversal rejection, CSV formula injection protection, abuse reporting, and Cloud Firestore per-file `AES-256-GCM` DEK envelope chunk encryption).
- **Android (`.\gradlew.bat --no-daemon assembleDebug testDebugUnitTest`)**: **`BUILD SUCCESSFUL` in 5m 20s** (`app-debug.apk` built and `:app:testDebugUnitTest` passed after all OWASP hardening, `SecurityIntegrityChecker`, safe external URI guard, Google Classroom drawer split, full-screen `JoinClassScreen`, `ClassroomFoldersScreen`, card `Share`/`Edit`/`Archive`/`Hide`/`Report abuse` sheets, `To-do` expandable week accordions + `Done` tab, `Your work` filter, and expandable `Help` topics updates).
