# SmartClass LMS — Complete Native Android & NestJS Learning Management System

SmartClass LMS is a full-stack, security-first Learning Management System inspired by Google Classroom, preserving the familiar classroom model (**Stream | Classwork | People | Grades** and **Create | Assign | Turn in | Grade | Return**) while implementing every enhancement and security control specified in `google_classroom_lms_blueprint.pdf` (16 pages).

---

## Repository Structure

```text
SmartClass/
├── android/SmartClass/        # Native Android app (Kotlin, Jetpack Compose, Material 3, Hilt, Room, WorkManager)
├── backend/                   # NestJS + TypeScript modular monolith + PostgreSQL + Socket.IO + Vitest
├── docs/
│   ├── REQUIREMENTS.md
│   ├── MODULE_MATRIX.md
│   ├── WORKFLOW.md
│   ├── DATABASE_DESIGN.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── SETUP_GUIDE.md
│   ├── API_DOCUMENTATION.md
│   ├── SECURITY_TEST_REPORT.md
│   └── REQUIREMENT_TRACEABILITY_REPORT.md
└── docker-compose.yml         # PostgreSQL 16, Redis 7, MinIO (private S3), ClamAV
```

---

## Core Features Implemented

- **User Roles & Relationship Authorization**: Student, Teacher / Primary Teacher, Co-Teacher (restricted), Institution Administrator, Guardian (restricted summaries), Developer / Integration (scoped). Every endpoint verifies institution membership, class enrollment, and resource ownership on the server.
- **Familiar Classroom Workflow**: `Stream` (real-time Socket.IO feed, announcement composer, pin, important, filters, drafts/scheduled posts, comments), `Classwork` (Assignments, Quiz Assignments, Questions, Materials, Topics, Reuse Post, Rubrics, Search, Favourites), `People` (Students, Co-Teachers, Class Code, Invitations, Mute/Unmute, Remove), `Grades` (Submission review, Rubric scoring, Comment bank, Return with/without grade, Gradebook matrix, Weighted & Total-Points formulas, CSV export).
- **Advanced Examinations**: Question bank (MCQ, Multi-select, Short/Long Answer, True/False), server-enforced start/end window and timer, question/option randomization, 30s idempotent autosave, objective auto-marking, manual evaluation, question analysis.
- **Attendance, Calendar, Analytics, Search**: Attendance sessions & student rates, unified monthly/weekly calendar, real DB-calculated student/class/institution analytics, authorization-filtered global search.
- **Offline Continuity**: Room local cache + WorkManager background sync with exponential backoff and idempotency keys (`OfflineSyncWorker`).
- **Security Architecture**: Argon2id password hashing, JWT + rotating refresh tokens, AES-256-GCM encrypted TOTP MFA secrets, Android Keystore `EncryptedSharedPreferences`, BiometricPrompt, magic-byte file inspection + SHA-256 + EICAR/ClamAV malware scanning, private file storage with access-controlled downloads, and append-only SHA-256 hash-chained `audit_events`.

---

## Quick Verification Status

- **Backend Build**: `npm run build` (`nest build`) compiled to `backend/dist/`.
- **Backend Automated Tests**: `npm test` (`vitest run`) — 4 test files, 19 tests passed (covering AT-01 through AT-12, gradebook formulas, assignment state machine, and advisory text similarity).
- **Android Build & Tests**: Native Android project targeting SDK 34 (`minSdk 26`) using Jetpack Compose + Material 3 + Gradle Kotlin DSL. See `docs/SETUP_GUIDE.md` for running & deploying.
