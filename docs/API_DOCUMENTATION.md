# API_DOCUMENTATION.md — SmartClass LMS REST & WebSocket API

**Base Prefix**: `/api/v1`  
**Authentication**: `Authorization: Bearer <accessToken>` (JWT, 15m expiry) + rotating HttpOnly `refreshToken` cookie/body (7d expiry).  
**Swagger**: Available at `/docs` when `NODE_ENV !== 'production'`.

---

## 1. Authentication & Identity (`/auth`, `/users`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/bootstrap-institution` | Public | Create new institution + initial ADMIN (unique slug required) |
| POST | `/auth/register` | Public | Register STUDENT or GUARDIAN only (privileged roles rejected) |
| POST | `/auth/login` | Public (5/15m throttle) | Login with email/password + optional `mfaCode` |
| POST | `/auth/refresh` | Public | Rotate refresh token and issue new access/refresh pair |
| POST | `/auth/logout` | Authenticated | Revoke active session in DB and clear cookie |
| GET | `/auth/sessions` | Authenticated | List user's active sessions |
| DELETE | `/auth/sessions/:id` | Authenticated | Revoke a specific session |
| POST | `/auth/mfa/setup` | Authenticated | Generate AES-256-GCM encrypted TOTP secret |
| POST | `/auth/mfa/verify` | Authenticated | Verify 6-digit TOTP code and enable MFA |
| POST | `/auth/forgot-password` | Public | Generate 1-hour SHA-256 hashed password reset token |
| POST | `/auth/reset-password` | Public | Reset password & revoke all active sessions |
| POST | `/auth/change-password` | Authenticated | Update password after verifying current Argon2id hash |
| GET | `/users/me` | Authenticated | Get authenticated profile & roles |
| PATCH | `/users/me` | Authenticated | Update displayName, phone, avatarUrl |

## 2. Dashboards & Classes (`/dashboard`, `/classes`, `/invitations`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/dashboard/student` | Authenticated | Enrolled classes, upcoming/missing work, grades, exams, notifications |
| GET | `/dashboard/teacher` | Teacher / Co-Teacher / Admin | Teaching classes, pending grading queue, deadlines |
| POST | `/classes` | Teacher / Admin | Create class + auto-generate 7-char class code |
| GET | `/classes` | Authenticated | List active/archived classes user belongs to |
| POST | `/classes/join` | Authenticated | Join class via class code (institution-isolated) |
| GET | `/classes/:id` | Course Member / Admin | Get class details (classCode hidden from students) |
| PATCH | `/classes/:id` | Teacher / Co-Teacher (limited) | Update class details & settings |
| DELETE | `/classes/:id` | Primary Teacher / Admin | Archive or delete class |
| POST | `/classes/:id/code/reset` | Primary Teacher / Admin | Regenerate class joining code |
| GET | `/classes/:courseId/members` | Course Member | List teachers and students |
| POST | `/classes/:courseId/invitations` | Teacher / Co-Teacher | Create student or co-teacher invitation |
| POST | `/invitations/accept` | Authenticated | Accept invitation token (institution-checked) |
| PATCH | `/classes/:courseId/members/:userId/mute` | Teacher / Co-Teacher | Mute or unmute student |
| DELETE | `/classes/:courseId/members/:userId` | Primary Teacher / Self | Remove member from class |

## 3. Class Stream & WebSocket (`/classes/:courseId/announcements`, `/stream`)

- **REST**: `GET /classes/:courseId/announcements?filter=all|announcements|deadlines|important|pinned|drafts`, `POST`, `PATCH /:aid`, `POST /:aid/pin`, `DELETE /:aid`, `POST /:aid/comments`.
- **WebSocket (`/stream` namespace)**: Events `joinCourse`, `leaveCourse`, emitting `announcement.created`, `announcement.updated`, `announcement.deleted`, `comment.created`.

## 4. Classwork, Topics, Assignments, Rubrics (`/classes/:courseId/...`)

- `GET/POST/DELETE` `/classes/:courseId/topics`
- `GET` `/classes/:courseId/classwork?topicId=&status=&type=&search=&favouritesOnly=&folder=`
- `GET/POST/PATCH/DELETE` `/classes/:courseId/assignments`, `POST .../materials`, `POST .../questions`, `POST .../assignments/reuse/:sourceId`, `POST .../assignments/:aid/bookmark`
- `GET/POST` `/classes/:courseId/rubrics`

## 5. Submissions, Grading & Gradebook

- `GET` `/classes/:courseId/assignments/:aid/my-submission` (Student own submission)
- `GET` `/classes/:courseId/assignments/:aid/submissions?status=` (Teacher only)
- `PATCH` `/classes/:courseId/assignments/:aid/my-submission/draft`
- `POST` `/classes/:courseId/assignments/:aid/turn-in` (Idempotent + server-clock deadline check)
- `POST` `/classes/:courseId/assignments/:aid/unsubmit`
- `GET` `/submissions/:id` (IDOR-guarded: owner or course teacher only)
- `POST` `/submissions/:id/comments` (Private comment)
- `POST` `/submissions/:id/similarity` (Teacher-only advisory N-gram/TF-IDF/MinHash check)
- `PATCH` `/submissions/:sid/grade`, `POST` `/submissions/:sid/return`, `GET` `/grades/:gid/history`
- `GET` `/classes/:courseId/gradebook`, `GET .../grades/export` (CSV), `PATCH .../grading-settings`, `POST .../grading-categories`, `GET/POST .../comment-bank`

## 6. Examinations, Attendance, Notifications, Analytics, Search, Files, Admin, Guardian

- **Exams**: `GET/POST /classes/:courseId/questions-bank`, `GET/POST /classes/:courseId/exams`, `POST /exams/:examId/attempts`, `PATCH /exam-attempts/:attemptId/answers`, `POST /exam-attempts/:attemptId/submit`, `PATCH /exam-attempts/:attemptId/questions/:questionId/grade`, `POST /exams/:examId/release-results`, `GET /exam-attempts/:attemptId/result`, `GET /exams/:examId/analysis`.
- **Attendance**: `GET/POST /classes/:courseId/attendance-sessions`, `PATCH /attendance-sessions/:sid/records`, `GET /students/me/attendance-summary`.
- **Notifications**: `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `GET/PATCH /notification-settings`, `POST /fcm/register-token`.
- **Analytics & Search & Calendar**: `GET /analytics/student/me`, `GET /analytics/class/:cid`, `GET /analytics/institution/current`, `GET /search?q=`, `GET /calendar/events`, `GET /classes/:courseId/export`.
- **Files**: `POST /files/upload` (multipart), `GET /files/:id/download` (authorized stream), `DELETE /files/:id`.
- **Admin, Institutions & Audit**: `GET /admin/dashboard`, `GET/POST /admin/users`, `POST/DELETE /admin/users/:id/roles`, `PATCH /admin/users/:id/suspend|activate`, `GET/PATCH /institutions/current`, `GET/POST/DELETE /institutions/departments`, `GET/POST /institutions/academic-terms`, `GET /audit-events`.
- **Guardian & Integrations**: `POST /guardian/relationships`, `GET /guardian/progress-summary`, `GET/POST /integrations`.
