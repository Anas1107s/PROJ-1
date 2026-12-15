# MODULE_MATRIX.md — SmartClass LMS
> Cross-reference: Module → Role → Screen → Actions → Backend → DB → Security → Testing

---

## Module 1: Authentication & Identity

| Attribute | Detail |
|---|---|
| **Module** | Authentication & Identity |
| **User Roles** | All roles |
| **Screens** | SplashScreen, LoginScreen, RegisterScreen, ForgotPasswordScreen, ResetPasswordScreen, ProfileScreen, AccountSettingsScreen, BiometricPromptScreen |
| **Available Actions** | Register, Login, Logout, Forgot Password, Reset Password, Update Profile, Change Password, Enable MFA, Enable Biometric, Account Switch, Sign Out |
| **Backend Requirements** | POST /auth/register, POST /auth/login, POST /auth/logout, POST /auth/forgot-password, POST /auth/reset-password, GET/PATCH /users/me, POST /auth/mfa/setup, POST /auth/mfa/verify, POST /auth/refresh |
| **Database Requirements** | User, Role, Session, MFACredential, PasswordResetToken, AuditEvent |
| **Security Requirements** | Argon2id hashing, unique salts, session rotation on login, secure HttpOnly cookies + Bearer token, rate limit on login (5 attempts / 15 min), MFA TOTP, Android Keystore biometric, audit login attempts |
| **Testing Requirements** | Login success/failure, brute-force rate limiting, password reset flow, session expiry, MFA enrollment, biometric bypass prevention |

---

## Module 2: Home Dashboard

| Attribute | Detail |
|---|---|
| **Module** | Home Dashboard |
| **User Roles** | Student, Teacher, Admin |
| **Screens** | StudentDashboardScreen, TeacherDashboardScreen, AdminDashboardScreen |
| **Available Actions** | View class cards, open class, view upcoming work, view notifications, navigate to calendar, navigate to to-do list, switch accounts |
| **Backend Requirements** | GET /dashboard/student, GET /dashboard/teacher, GET /dashboard/admin |
| **Database Requirements** | Class, Enrollment, Assignment, Submission, Notification, Announcement |
| **Security Requirements** | Role-gated endpoint, institution membership check, never return other users' private data |
| **Testing Requirements** | Student sees only their classes, teacher sees only their classes, admin sees institution-scoped data |

---

## Module 3: Class Management

| Attribute | Detail |
|---|---|
| **Module** | Class Management |
| **User Roles** | Teacher (create/edit/archive), Student (join), Admin (manage all), Co-teacher (limited edit) |
| **Screens** | ClassListScreen, CreateClassScreen, EditClassScreen, ClassDetailScreen, JoinClassScreen, ClassSettingsScreen, ClassMembersScreen |
| **Available Actions** | Create class, Join class (code/link), Edit class details, Archive/Delete class, Generate class code, Reset class code, Disable class code, Copy invitation link, Invite students, Invite co-teachers, Remove member, Mute/Unmute student |
| **Backend Requirements** | POST /classes, GET /classes, GET /classes/:id, PATCH /classes/:id, DELETE /classes/:id, POST /classes/:id/join, POST /classes/:id/invitations, POST /classes/:id/code/reset, GET /classes/:id/members, DELETE /classes/:id/members/:userId |
| **Database Requirements** | Course/Class, Enrollment, Invitation, Membership |
| **Security Requirements** | Only primary teacher can delete/archive; co-teacher cannot change code; institution membership verified before join; class code brute-force protection |
| **Testing Requirements** | Join with valid code, join with expired/invalid code, teacher-only delete, cross-institution join prevented |

---

## Module 4: Class Stream

| Attribute | Detail |
|---|---|
| **Module** | Class Stream |
| **User Roles** | Teacher (post/edit/delete/schedule), Student (comment if permitted), Co-teacher (post/edit) |
| **Screens** | StreamScreen, AnnouncementDetailScreen, ComposeAnnouncementScreen |
| **Available Actions** | View feed, Post announcement, Comment, Edit post, Delete post, Schedule post, Save draft, Add attachment, Pin announcement, Filter stream (announcements/deadlines/important), View meeting link |
| **Backend Requirements** | GET /classes/:id/announcements, POST /classes/:id/announcements, PATCH /classes/:id/announcements/:aid, DELETE /classes/:id/announcements/:aid, POST /classes/:id/announcements/:aid/pin, GET /classes/:id/announcements/:aid/comments, POST /classes/:id/announcements/:aid/comments |
| **Database Requirements** | Announcement, Comment, FileObject, Topic |
| **Security Requirements** | Student comment permission from class settings; teacher/co-teacher can delete any post; student can only delete own comment; file attachment permission validated |
| **Testing Requirements** | Stream permission enforcement (restricted student cannot post), pin announcement visible to all class members, schedule announcement appears at correct time |

---

## Module 5: Classwork

| Attribute | Detail |
|---|---|
| **Module** | Classwork |
| **User Roles** | Teacher (create/edit/delete/schedule), Student (view/submit), Co-teacher (create/edit with limits) |
| **Screens** | ClassworkScreen, AssignmentDetailScreen, MaterialDetailScreen, QuestionDetailScreen, TopicManagementScreen, ClassworkSearchScreen |
| **Available Actions** | Create (Assignment/Quiz/Question/Material), Edit, Delete, Schedule, Save draft, Reuse post, Create topic, Add to favourite, Organize in folder, Search classwork, Filter by topic/status |
| **Backend Requirements** | GET /classes/:id/classwork, POST /classes/:id/assignments, POST /classes/:id/materials, POST /classes/:id/questions, POST /classes/:id/exams, GET /classes/:id/topics, POST /classes/:id/topics, PATCH/DELETE /classes/:id/topics/:tid |
| **Database Requirements** | Assignment, Material, Question, Exam, Topic, FileObject, AssignmentAttachment |
| **Security Requirements** | Only teacher/co-teacher can create; student cannot access unscheduled/draft posts; topic scoped to class |
| **Testing Requirements** | Scheduled post does not appear before scheduled time, draft not visible to students, reused post creates independent copy |

---

## Module 6: Assignment Creation

| Attribute | Detail |
|---|---|
| **Module** | Assignment Creation |
| **User Roles** | Teacher, Co-teacher |
| **Screens** | CreateAssignmentScreen, EditAssignmentScreen, RubricBuilderScreen, AttachmentPickerScreen |
| **Available Actions** | Set title, Set instructions, Add/Remove attachments, Set points, Set due date/time, Set topic, Set audience (all/selected students), Create individual copies, Attach rubric, Save draft, Schedule, Assign/Post, Edit, Delete, Reuse |
| **Backend Requirements** | POST /classes/:id/assignments (with multipart or file refs), PATCH /classes/:id/assignments/:aid, DELETE /classes/:id/assignments/:aid, POST /rubrics, GET/PATCH /rubrics/:rid |
| **Database Requirements** | Assignment, AssignmentAttachment, Rubric, RubricCriterion, FileObject |
| **Security Requirements** | Only teacher creates; individual copies created server-side; file ownership transfer to student copy on assignment |
| **Testing Requirements** | Draft not visible to students, scheduled assignment visible after time, individual copies isolated per student |

---

## Module 7: Student Submission

| Attribute | Detail |
|---|---|
| **Module** | Student Assignment Submission |
| **User Roles** | Student |
| **Screens** | AssignmentDetailScreen (student view), SubmissionScreen, SubmissionHistoryScreen, FeedbackScreen |
| **Available Actions** | Open assignment, View instructions, Download attachments, Upload files, Remove attachment, Save draft, Turn in, Unsubmit, Add private comment, View submission timestamp, View submission history, View grade and feedback, View rubric, Mark as done |
| **Backend Requirements** | GET /classes/:id/assignments/:aid/my-submission, POST /classes/:id/assignments/:aid/submissions, PATCH /submissions/:sid, POST /submissions/:sid/turn-in, POST /submissions/:sid/unsubmit, POST /submissions/:sid/comments (private) |
| **Database Requirements** | Submission, SubmissionVersion, FileObject, Comment |
| **Security Requirements** | Student can only access own submission; unsubmit requires teacher/policy permission; upload file type validated; deadline enforced server-side |
| **Testing Requirements** | Cannot access other student submission, turn-in after deadline rejected, duplicate turn-in idempotent, unsubmit requires permission |

---

## Module 8: Teacher Grading

| Attribute | Detail |
|---|---|
| **Module** | Teacher Grading |
| **User Roles** | Teacher, Co-teacher (with grading permission) |
| **Screens** | SubmissionListScreen, GradingScreen, RubricScoringScreen, CommentBankScreen |
| **Available Actions** | Select student submission, Filter by status, Preview/Download attachment, Enter grade, Add comment, Use comment bank, Score rubric, Return (with/without grade), Navigate Next/Previous student, View grade history |
| **Backend Requirements** | GET /classes/:id/assignments/:aid/submissions, GET /submissions/:sid, PATCH /submissions/:sid/grade, POST /submissions/:sid/return, GET /grades/:gid/history, POST /classes/:id/comment-bank, GET /classes/:id/comment-bank |
| **Database Requirements** | Submission, Grade, Rubric, RubricCriterion, Comment, GradeHistory, CommentBank |
| **Security Requirements** | Teacher can only grade students in their authorized class; grade history append-only; returned grade triggers notification |
| **Testing Requirements** | Teacher cannot grade student from different class, grade change creates audit log, return triggers student notification |

---

## Module 9: Gradebook

| Attribute | Detail |
|---|---|
| **Module** | Gradebook |
| **User Roles** | Teacher (edit), Student (view own), Admin (view all) |
| **Screens** | GradebookScreen, GradingSettingsScreen, GradeExportScreen |
| **Available Actions** | View gradebook grid, Edit grade cell, Configure grading settings (total points/weighted), Sort students/assignments, Filter, Export grades (CSV), View grade history |
| **Backend Requirements** | GET /classes/:id/gradebook, PATCH /classes/:id/grading-settings, GET /classes/:id/grades/export |
| **Database Requirements** | Grade, Assignment, Submission, GradingCategory, GradeHistory |
| **Security Requirements** | Student can only see own grades; teacher sees class grades; weighted calculation server-side; export requires explicit permission |
| **Testing Requirements** | Student cannot see peer grades in gradebook API, weighted grade formula verified, export CSV contains correct data |

---

## Module 10: Examination System

| Attribute | Detail |
|---|---|
| **Module** | Advanced Examination System |
| **User Roles** | Teacher (create/manage), Student (attempt), Co-teacher (assist) |
| **Screens** | ExamListScreen, CreateExamScreen, ExamAttemptScreen, ExamResultScreen, QuestionBankScreen, ExamAnalysisScreen |
| **Available Actions** | Create exam, Add questions from bank, Configure duration/start/end, Publish exam, Randomize questions/options, Start attempt, Auto-save answers, Submit, View timer, View result, Teacher: manual evaluate long answers, View question analysis |
| **Backend Requirements** | POST /classes/:id/exams, GET /classes/:id/exams, POST /exams/:eid/attempts, PATCH /exam-attempts/:aid/answers, POST /exam-attempts/:aid/submit, GET /exam-attempts/:aid/result, GET /exams/:eid/analysis |
| **Database Requirements** | Exam, ExamAttempt, Question, QuestionBank, ExamAnswer, Grade |
| **Security Requirements** | Server enforces time window; device clock NOT trusted; student can only see own attempt; autosave idempotent; submission after end time rejected |
| **Testing Requirements** | Submission after deadline rejected, autosave does not create duplicate, randomization verified, auto-marking correct for MCQ |

---

## Module 11: Attendance

| Attribute | Detail |
|---|---|
| **Module** | Attendance |
| **User Roles** | Teacher (create session, mark), Admin (view reports), Student (view own) |
| **Screens** | AttendanceScreen, CreateAttendanceSessionScreen, AttendanceSummaryScreen, AttendanceReportScreen |
| **Available Actions** | Create session, Mark present/absent/late, Edit attendance, View history, View summary, Generate report |
| **Backend Requirements** | POST /classes/:id/attendance-sessions, GET /classes/:id/attendance-sessions, PATCH /attendance-sessions/:sid/records, GET /students/:uid/attendance-summary |
| **Database Requirements** | AttendanceSession, AttendanceRecord, Enrollment |
| **Security Requirements** | Only teacher can create/modify; student can only view own record; admin scoped to institution |
| **Testing Requirements** | Student cannot modify own attendance, teacher cannot access attendance from unauthorized class |

---

## Module 12: Notifications

| Attribute | Detail |
|---|---|
| **Module** | Notifications |
| **User Roles** | All (receive), Teachers (some actions trigger), Admin (monitor) |
| **Screens** | NotificationCenterScreen, NotificationSettingsScreen |
| **Available Actions** | View notifications, Mark read/unread, View notification history, Configure per-class settings, Configure category preferences, Set quiet hours, Enable daily digest, Set priority |
| **Backend Requirements** | GET /notifications, PATCH /notifications/:nid/read, GET /notification-settings, PATCH /notification-settings, POST /fcm/register-token |
| **Database Requirements** | Notification, NotificationSettings, FCMToken |
| **Security Requirements** | User can only see own notifications; FCM token tied to user+device; duplicate notification prevention (idempotency key) |
| **Testing Requirements** | Duplicate notifications not sent, quiet hours respected, category opt-out works, push arrives for grade return |

---

## Module 13: Calendar

| Attribute | Detail |
|---|---|
| **Module** | Calendar |
| **User Roles** | All |
| **Screens** | CalendarScreen (monthly/weekly views), EventDetailScreen |
| **Available Actions** | View monthly/weekly calendar, View upcoming deadlines, Open event detail, Navigate months/weeks |
| **Backend Requirements** | GET /calendar/events?from=&to=&classId= |
| **Database Requirements** | Assignment (due date), Exam, AttendanceSession |
| **Security Requirements** | Only return events user is authorized to see |
| **Testing Requirements** | Student does not see calendar events from unauthorized classes |

---

## Module 14: Analytics & Reports

| Attribute | Detail |
|---|---|
| **Module** | Analytics |
| **User Roles** | Student (own), Teacher (class), Admin (institution) |
| **Screens** | StudentAnalyticsScreen, ClassAnalyticsScreen, AdminAnalyticsScreen |
| **Available Actions** | View completion rate, View grade trends, View missing work, View attendance summary, View exam performance, View grade distribution, Export report |
| **Backend Requirements** | GET /analytics/student/:uid, GET /analytics/class/:cid, GET /analytics/institution/:iid |
| **Database Requirements** | Submission, Grade, AttendanceRecord, ExamAttempt |
| **Security Requirements** | Analytics computed from actual DB records; student can only see own; teacher scoped to class; admin scoped to institution |
| **Testing Requirements** | Metrics verified against source records, no cross-institution leakage |

---

## Module 15: Search

| Attribute | Detail |
|---|---|
| **Module** | Global Search |
| **User Roles** | All |
| **Screens** | SearchScreen |
| **Available Actions** | Search classes, announcements, assignments, materials, topics |
| **Backend Requirements** | GET /search?q=&type= (uses PostgreSQL full-text search) |
| **Database Requirements** | Full-text indexes on title, description, content fields |
| **Security Requirements** | Results filtered to authorized resources; never return unauthorized content |
| **Testing Requirements** | Student cannot find content from unenrolled class via search |

---

## Module 16: File Management

| Attribute | Detail |
|---|---|
| **Module** | File Management |
| **User Roles** | All (upload/download their authorized files) |
| **Screens** | FilePickerComponent, AttachmentPreviewScreen |
| **Available Actions** | Upload file, Download file, Preview attachment, Delete own attachment |
| **Backend Requirements** | POST /files/upload (multipart), GET /files/:fid/download (access-controlled), DELETE /files/:fid |
| **Database Requirements** | FileObject (id, name, size, mimeType, sha256Hash, storageKey, ownerId, uploadedAt) |
| **Security Requirements** | File type allow-list, file signature inspection, size limits, SHA-256 integrity, private storage (no public URL), token-gated download, malware scan on upload |
| **Testing Requirements** | Guessed file ID cannot be downloaded by unauthorized user, malicious extension rejected, oversized file rejected |

---

## Module 17: Institution & Academic Management

| Attribute | Detail |
|---|---|
| **Module** | Institution & Academic Management |
| **User Roles** | Admin |
| **Screens** | AdminDashboardScreen, InstitutionSettingsScreen, DepartmentManagementScreen, AcademicTermScreen, UserManagementScreen, RoleManagementScreen, AuditLogScreen |
| **Available Actions** | CRUD institution, CRUD department, CRUD academic term, Manage users, Assign roles, Suspend/activate accounts, View audit logs, Configure policies, View reports |
| **Backend Requirements** | Full CRUD on /institutions, /departments, /academic-terms, /admin/users, /admin/roles, GET /audit-events |
| **Database Requirements** | Institution, Department, AcademicTerm, User, Role, AuditEvent |
| **Security Requirements** | Admin scoped to institution; no cross-institution admin access; all admin actions audited |
| **Testing Requirements** | Admin from Institution A cannot access Institution B's data, audit log captures all admin actions |

---

## Module 18: Guardian & Integration

| Attribute | Detail |
|---|---|
| **Module** | Guardian & Integration Management |
| **User Roles** | Guardian (restricted view), Admin (manage relationships), Integration (API scopes) |
| **Screens** | GuardianDashboardScreen, IntegrationManagementScreen |
| **Available Actions** | View student progress summary, View missing work, View upcoming deadlines, View class activity, Manage guardian relationships (admin), Configure integrations |
| **Backend Requirements** | GET /guardian/progress-summary, POST /guardian/relationships, GET /integrations, POST /integrations/:id/connect |
| **Database Requirements** | GuardianRelationship, IntegrationConnection |
| **Security Requirements** | Guardian cannot see raw submission data; relationship requires admin approval; integration scopes explicitly authorized |
| **Testing Requirements** | Guardian cannot access submission details, integration cannot exceed authorized scopes |
