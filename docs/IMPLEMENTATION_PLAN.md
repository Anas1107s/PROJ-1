# IMPLEMENTATION_PLAN.md — SmartClass LMS
> Phase-by-phase development plan with dependencies, criteria and testing procedures

---

## Overview

| Phase | Name | Duration (Estimate) | Status |
|---|---|---|---|
| 0 | Requirements & Planning | Done | ✅ DONE |
| 1 | Foundation: Auth, Institutions, Roles, Audit | Week 1–2 | CURRENT |
| 2 | Classes: Create/Join, Roster, Settings | Week 3 | PENDING |
| 3 | Stream & Materials | Week 4 | PENDING |
| 4 | Assignments, Drafts, Submission | Week 5–6 | PENDING |
| 5 | Grading, Rubrics, Gradebook | Week 7 | PENDING |
| 6 | Notifications (in-app + push) | Week 8 | PENDING |
| 7 | Advanced Examinations | Week 9–10 | PENDING |
| 8 | Analytics & Reports | Week 11 | PENDING |
| 9 | Integrations, Import/Export, Offline | Week 12 | PENDING |
| 10 | Security Verification, Tests, Release | Week 13–14 | PENDING |

---

## Phase 0: Requirements & Planning (COMPLETE)

### Deliverables
- [x] REQUIREMENTS.md
- [x] MODULE_MATRIX.md
- [x] WORKFLOW.md
- [x] DATABASE_DESIGN.md
- [x] IMPLEMENTATION_PLAN.md

### Exit Condition
Every role and workflow defined ✅

---

## Phase 1: Foundation — Auth, Institutions, Roles, Audit

### Backend Tasks
- [ ] Project setup: NestJS + TypeScript + PostgreSQL + TypeORM
- [ ] Database migrations for: institutions, users, roles, user_roles, sessions, mfa_credentials, password_reset_tokens, audit_events
- [ ] AuthModule: register, login, logout, refresh token
- [ ] Argon2id password hashing
- [ ] JWT access token + refresh token (HttpOnly cookie + Bearer)
- [ ] Session rotation on login
- [ ] Rate limiting: 5 login attempts / 15 min per IP+email
- [ ] MFA TOTP setup and verify endpoints
- [ ] Password reset flow (email token, 1-hour expiry)
- [ ] RBAC middleware: role guard + institution membership guard
- [ ] AuditService: append-only event recording
- [ ] Audit events on: login, logout, failed login, password change, role change

### Android Tasks
- [ ] Android project setup: Kotlin + Jetpack Compose + Hilt
- [ ] Gradle Kotlin DSL configuration
- [ ] Retrofit + OkHttp setup (with interceptors for auth headers)
- [ ] Room database setup
- [ ] DataStore for token and preferences
- [ ] Android Keystore biometric storage
- [ ] SplashScreen → auto-navigate based on token validity
- [ ] LoginScreen (email/password, biometric option)
- [ ] RegisterScreen
- [ ] ForgotPasswordScreen / ResetPasswordScreen
- [ ] ProfileScreen
- [ ] AuthViewModel + AuthRepository

### Dependencies
- PostgreSQL instance running
- SMTP service for password reset emails
- Android project template ready

### Exit Condition
- Access-control tests pass
- Login, registration, session expiry, rate limiting verified
- Audit log populated on login events

---

## Phase 2: Classes — Create/Join, Roster, Invitations, Settings

### Backend Tasks
- [ ] Database migrations: courses, enrollments, invitations, topics
- [ ] CoursesModule CRUD
- [ ] Class code generation (cryptographically random 6-char alphanumeric)
- [ ] Join by class code endpoint (verify code, create enrollment)
- [ ] Join by invitation token endpoint
- [ ] Invitation create/accept/decline/revoke
- [ ] Enrollment CRUD (add/remove members)
- [ ] ClassSettingsEndpoints: update stream permission, meeting link, etc.
- [ ] Class code reset / disable

### Android Tasks
- [ ] ClassListScreen (student: enrolled classes; teacher: created classes)
- [ ] ClassDetailScreen with tabs: Stream | Classwork | People | Grades
- [ ] CreateClassScreen
- [ ] JoinClassScreen (class code entry + scan QR)
- [ ] EditClassScreen
- [ ] ClassSettingsScreen
- [ ] PeopleScreen (members list, invite, remove, mute)
- [ ] InvitationScreen
- [ ] ClassViewModel + ClassRepository

### Exit Condition
- Student/teacher class lifecycle works end-to-end
- Cross-institution join prevented
- Class code brute-force protection verified

---

## Phase 3: Stream & Materials

### Backend Tasks
- [ ] Database migrations: announcements, announcement_attachments, comments, file_objects
- [ ] AnnouncementsModule CRUD (with status: DRAFT | SCHEDULED | PUBLISHED)
- [ ] Scheduled post job (checks every minute for posts to publish)
- [ ] CommentsModule (class and private comments)
- [ ] FileUploadModule (multipart → S3-compatible storage)
  - File type allow-list validation
  - File signature inspection
  - SHA-256 hash computation
  - ClamAV scan job (async)
- [ ] File download endpoint (access-controlled signed URL)
- [ ] MaterialsModule (materials do not require submission)
- [ ] TopicsModule CRUD
- [ ] Stream permission enforcement from class settings
- [ ] Pin announcement endpoint
- [ ] Filter parameters on GET /announcements (category, pinned, is_important)

### Android Tasks
- [ ] StreamScreen with LazyColumn (announcements feed)
- [ ] AnnouncementDetailScreen
- [ ] ComposeAnnouncementScreen (rich text, attachments, schedule, draft)
- [ ] Stream filters (announcements | deadlines | important)
- [ ] AttachmentPicker (file, link, YouTube)
- [ ] AttachmentPreviewScreen (PDF, image, video)
- [ ] TopicManagementScreen
- [ ] MaterialDetailScreen
- [ ] StreamViewModel + StreamRepository
- [ ] FileUploadManager (with retry, progress)

### Exit Condition
- Announcements visible to enrolled students only
- File uploads validated and scanned
- Scheduled posts appear at correct time
- Student comment permission from class settings enforced

---

## Phase 4: Assignments — Create, Draft, Submit, Reclaim

### Backend Tasks
- [ ] Database migrations: assignments, assignment_attachments, assignment_students, submissions, submission_versions, submission_attachments
- [ ] AssignmentsModule CRUD
- [ ] Assignment state machine (see WORKFLOW.md)
- [ ] Submit endpoint (deadline enforcement via server timestamp)
- [ ] Unsubmit endpoint (permission check)
- [ ] SubmissionVersion creation on each turn-in
- [ ] Individual copy creation on assignment publish
- [ ] MISSING status job (runs after deadline, marks unsubmitted as MISSING)
- [ ] Idempotency check on submit (prevent duplicate submissions)
- [ ] Rubric CRUD

### Android Tasks
- [ ] ClassworkScreen (list with topic grouping, search, filter)
- [ ] AssignmentDetailScreen (student view)
- [ ] SubmissionScreen (upload, draft, turn-in)
- [ ] SubmissionHistoryScreen
- [ ] CreateAssignmentScreen (all fields including rubric, schedule, audience)
- [ ] EditAssignmentScreen
- [ ] RubricBuilderScreen
- [ ] WorkManager: offline draft queue
- [ ] WorkManager: file upload retry
- [ ] AssignmentViewModel, SubmissionViewModel

### Exit Condition
- Assignment state transitions validated server-side
- Deadline enforcement via server timestamp
- Duplicate submission prevented
- Offline draft persists and uploads on reconnect

---

## Phase 5: Grading — Rubrics, Grades, Gradebook

### Backend Tasks
- [ ] Database migrations: grades, grade_history, rubric_scores, grading_categories, comment_bank_entries
- [ ] GradingModule: enter/update grade, return submission
- [ ] Grade history (append-only via trigger or service logic)
- [ ] Rubric scoring endpoint
- [ ] Comment bank CRUD
- [ ] Gradebook endpoint (pivot: students × assignments)
- [ ] Weighted grade calculation (server-side)
- [ ] Grade export (CSV generation)
- [ ] Grade change audit event

### Android Tasks
- [ ] SubmissionListScreen (teacher view, with status filter)
- [ ] GradingScreen (grade field, comments, rubric scorer, return button)
- [ ] CommentBankScreen
- [ ] RubricScoringScreen
- [ ] GradebookScreen (data table, sort, filter)
- [ ] GradingSettingsScreen (total points / weighted categories)
- [ ] GradeExportScreen
- [ ] StudentGradeViewScreen (student sees own grade + feedback)
- [ ] GradingViewModel, GradebookViewModel

### Exit Condition
- Grade history append-only
- Authorization: teacher only grades class students
- Weighted formula verified
- Grade change creates audit log entry

---

## Phase 6: Notifications

### Backend Tasks
- [ ] Database migrations: notifications, notification_settings, fcm_tokens
- [ ] NotificationService: create notification records
- [ ] FCM push dispatch (Firebase Admin SDK)
- [ ] Email dispatch (Nodemailer + SMTP)
- [ ] Job queue integration (BullMQ)
- [ ] Event hooks: assignment published → notify, grade returned → notify, etc.
- [ ] Quiet hours check before push dispatch
- [ ] Daily digest accumulation and scheduled send
- [ ] Idempotency key on notifications
- [ ] Notification settings API
- [ ] FCM token registration endpoint

### Android Tasks
- [ ] FCM setup (google-services.json, FirebaseMessagingService)
- [ ] NotificationCenterScreen (list, read/unread)
- [ ] NotificationSettingsScreen (per-class, per-category, quiet hours, digest)
- [ ] In-app notification badge
- [ ] Deep link from push notification to relevant screen
- [ ] NotificationViewModel

### Exit Condition
- No duplicate notifications
- Quiet hours respected
- Push arrives on grade return
- FCM token tied to user+device

---

## Phase 7: Advanced Examinations

### Backend Tasks
- [ ] Database migrations: questions, question_options, exams, exam_questions, exam_attempts, exam_answers
- [ ] ExamsModule CRUD
- [ ] Question bank CRUD with FTS
- [ ] Exam attempt start (server records start_at, enforces window)
- [ ] Auto-save answers (idempotent UPSERT)
- [ ] Submit exam (server validates within time window)
- [ ] Auto-mark MCQ, Multi-select, True/False
- [ ] Manual evaluation endpoint (long/short answers)
- [ ] Release results endpoint
- [ ] Question analysis endpoint (per-question class stats)
- [ ] Randomization: shuffle questions and options at attempt creation

### Android Tasks
- [ ] ExamListScreen
- [ ] CreateExamScreen (questions, duration, time window, randomization)
- [ ] QuestionBankScreen (create, edit, search, tag)
- [ ] ExamAttemptScreen (questions, timer, auto-save)
- [ ] ExamResultScreen
- [ ] ExamAnalysisScreen (teacher view)
- [ ] Timer: computed from server-recorded start + duration
- [ ] ExamViewModel

### Exit Condition
- Submission after deadline rejected
- Auto-save idempotent (no duplicate answers)
- Randomization verified per attempt
- Auto-marking correct for MCQ

---

## Phase 8: Analytics & Reports

### Backend Tasks
- [ ] AnalyticsModule
- [ ] Student analytics: completion rate, grade trend, missing work, attendance, exam performance
- [ ] Class analytics: distribution, submission status summary, missing assignments, question analysis
- [ ] Institution analytics: overview, course stats, department stats, user activity
- [ ] All metrics computed from actual DB records

### Android Tasks
- [ ] StudentAnalyticsScreen (charts: completion, grade trend, attendance)
- [ ] ClassAnalyticsScreen (teacher: distribution, submission rates)
- [ ] AdminAnalyticsScreen
- [ ] Chart library integration (Vico or MPAndroidChart)
- [ ] AnalyticsViewModel

### Exit Condition
- Metrics verified against source records
- No cross-institution data leakage

---

## Phase 9: Integrations, Import/Export, Offline

### Backend Tasks
- [ ] Calendar events API
- [ ] Grade CSV export
- [ ] Integration connections CRUD
- [ ] Guardian relationships and progress summary API
- [ ] Import/export workflows (standards-based CSV/JSON)

### Android Tasks
- [ ] CalendarScreen (monthly/weekly views)
- [ ] GuardianDashboardScreen
- [ ] IntegrationManagementScreen
- [ ] Offline: WorkManager sync jobs with retry + exponential backoff
- [ ] Conflict resolution UI
- [ ] Sync status indicator in app
- [ ] Network state monitor (ConnectivityManager)

### Exit Condition
- Offline draft persists and syncs on reconnect
- Guardian cannot access raw submission data
- Integration cannot exceed authorized scopes

---

## Phase 10: Security Verification, Tests, Release

### Backend Tasks
- [ ] OWASP ASVS 5.0.0 checklist review
- [ ] Penetration testing against all 17 threat categories
- [ ] Recovery drill (backup restore test)
- [ ] Rate limiting review
- [ ] Security headers (Helmet.js)
- [ ] Input validation review (class-validator on all DTOs)
- [ ] SQL injection test (parameterized query audit)
- [ ] IDOR test (all /submissions/:id, /files/:id, /grades/:id)

### Android Tasks
- [ ] Token storage audit (must use EncryptedSharedPreferences / Android Keystore)
- [ ] Log audit (no credentials or sensitive data in logs)
- [ ] Network security config (certificate pinning)
- [ ] ProGuard / R8 minification and obfuscation

### Testing
- [ ] 12 mandatory acceptance tests (see REQUIREMENTS.md §6)
- [ ] Unit tests: all business logic, state machines, grade calculations
- [ ] Integration tests: all API endpoints
- [ ] Android UI tests: Compose testing, screen navigation
- [ ] Security tests: all 17 threat categories

### Exit Condition
- All 12 acceptance tests PASS
- No CRITICAL or HIGH severity findings unresolved
- Existing workflows verified after each new feature (regression)
- Requirement traceability report complete

---

## Technology Stack

### Android
| Component | Technology |
|---|---|
| Language | Kotlin |
| UI | Jetpack Compose + Material 3 |
| Navigation | Navigation Compose |
| Architecture | MVVM + Clean Architecture (domain/data/presentation) |
| DI | Hilt |
| Networking | Retrofit 2 + OkHttp 4 |
| Local DB | Room |
| Preferences | DataStore |
| Background | WorkManager |
| Auth Storage | EncryptedSharedPreferences + Android Keystore |
| Biometric | BiometricPrompt API |
| Push | Firebase Cloud Messaging |
| Async | Kotlin Coroutines + Flow |
| Images | Coil |
| Charts | Vico |
| Build | Gradle Kotlin DSL |

### Backend
| Component | Technology |
|---|---|
| Runtime | Node.js 22 LTS |
| Language | TypeScript |
| Framework | NestJS |
| ORM | TypeORM |
| Database | PostgreSQL 16 |
| Cache/Queue | Redis + BullMQ |
| File Storage | MinIO (S3-compatible, local/self-hosted) |
| Real-time | Socket.IO |
| Auth | JWT (access + refresh) + Argon2id |
| Email | Nodemailer |
| Push | Firebase Admin SDK |
| Validation | class-validator + class-transformer |
| Security | Helmet.js, express-rate-limit, CORS |
| Testing | Jest |
| Malware | ClamAV (clamscan) |

---

## Acceptance Test Matrix

| Test # | Description | Test Type | Status |
|---|---|---|---|
| AT-01 | Student cannot read another student's private submission | Integration + Security | PENDING |
| AT-02 | Student cannot change grade by editing a request | Security (IDOR) | PENDING |
| AT-03 | Teacher cannot access class outside their authorization | Integration | PENDING |
| AT-04 | Institution A cannot enumerate Institution B's records | Security (Tenant isolation) | PENDING |
| AT-05 | Guessed file URL does not expose private file | Security | PENDING |
| AT-06 | Expired session cannot perform actions | Integration | PENDING |
| AT-07 | Repeated submit requests do not create duplicate submissions | Idempotency | PENDING |
| AT-08 | Device clock change cannot bypass deadline | Security | PENDING |
| AT-09 | Grade changes are auditable | Audit | PENDING |
| AT-10 | File uploads are validated and scanned | Integration | PENDING |
| AT-11 | Backup restoration is tested | Recovery | PENDING |
| AT-12 | Existing workflows still work after new features | Regression | PENDING |
