# REQUIREMENTS.md — SmartClass LMS
> **Source:** google_classroom_lms_blueprint.pdf (16 pages, analyzed 2026-11-29)

---

## 1. Project Purpose

Build a native Android Learning Management System (LMS) inspired by Google Classroom. It retains the familiar classroom workflow (Stream → Classwork → People → Grades) while adding improvements in examinations, analytics, notifications, offline support, and institution management. Security and privacy are non-negotiable first-class requirements.

---

## 2. User Roles & Permissions

| Role | Responsibilities | Permissions Boundary |
|---|---|---|
| **Student** | Join classes, read materials, submit work, view feedback and grades | Own classes and own submissions; participate where allowed |
| **Teacher / Primary Teacher** | Create classes and classwork, manage students, grade and return work | Manage assigned classes and student work |
| **Co-teacher** | Help manage classwork and students | Class permissions, some actions restricted to primary teacher |
| **Institution Administrator** | Manage domain, users, policies, rosters and access | Administrative controls scoped to institution |
| **Guardian** | Receive permitted progress summaries | Limited summary/preview access; not equivalent to student or teacher |
| **Developer / Integration** | Connect approved external tools through APIs/add-ons | Only explicitly authorized scopes and resources |

**Design Principle:** Roles alone are not sufficient. Every request must verify the user's relationship to the specific institution, class, assignment, submission and file.

---

## 3. Functional Requirements by Module

### FR-001: Authentication & Identity
- FR-001.1: User registration with email/password
- FR-001.2: Secure login with JWT session management
- FR-001.3: Logout with session invalidation
- FR-001.4: Password recovery via secure email token
- FR-001.5: Profile management (name, avatar, preferences)
- FR-001.6: Account settings management
- FR-001.7: Role identification (student/teacher/admin/guardian)
- FR-001.8: Institution association at registration
- FR-001.9: Session expiry and rotation
- FR-001.10: Optional MFA (TOTP or passkey)
- FR-001.11: Biometric authentication (Android Keystore)
- FR-001.12: Account switching where supported
- FR-001.13: Password hashing using Argon2id with unique salts
- FR-001.14: Secure recovery procedures that do not bypass identity checks

### FR-002: Home Dashboard
- FR-002.1 (Student): Enrolled classes, upcoming assignments, missing assignments, recent announcements, recent grades, upcoming examinations, notifications
- FR-002.2 (Teacher): Created classes, pending submissions, assignments requiring grading, upcoming deadlines, student progress, recent class activity
- FR-002.3 (Admin): Institution statistics, users, courses, departments, security events, reports
- FR-002.4: Role-specific navigation and dashboard cards
- FR-002.5: To-do / work list (upcoming, assigned, missing, completed)
- FR-002.6: Calendar shortcut

### FR-003: Class Management
- FR-003.1: Create class (name, section, subject, room, description)
- FR-003.2: Join class using invitation link or class code
- FR-003.3: Edit class details
- FR-003.4: Delete or archive class (primary teacher only)
- FR-003.5: Class code generation and display
- FR-003.6: Reset or disable class code
- FR-003.7: Copy invitation link
- FR-003.8: Student enrollment (invitation or class code)
- FR-003.9: Teacher/co-teacher enrollment via invitation
- FR-003.10: Co-teacher management with restricted permissions
- FR-003.11: Class settings (stream permissions, classwork on stream, meet link)
- FR-003.12: Pending invitations visibility

### FR-004: Class Stream
- FR-004.1: View announcements and class activity feed in reverse-chronological order
- FR-004.2: Post announcement (teacher/co-teacher)
- FR-004.3: Comment on posts (permission-controlled)
- FR-004.4: Edit and delete posts (own posts; teacher can delete any)
- FR-004.5: Attach files, links, YouTube videos, images to announcements
- FR-004.6: Schedule announcements for future publishing
- FR-004.7: Save announcement as draft
- FR-004.8: Configure stream permissions (students can post/comment, comment only, restricted)
- FR-004.9: Class meeting link display
- FR-004.10 (IMPROVEMENT): Announcement filters (announcements, deadlines, important)
- FR-004.11 (IMPROVEMENT): Pin important notices
- FR-004.12 (IMPROVEMENT): Better navigation for large classes

### FR-005: Classwork
- FR-005.1: Create Assignment
- FR-005.2: Create Quiz Assignment
- FR-005.3: Create Question (short-answer or multiple-choice)
- FR-005.4: Create Material (no submission required)
- FR-005.5: Create Topic (grouping)
- FR-005.6: Reuse post (copy prior classwork item)
- FR-005.7: Schedule classwork for future publication
- FR-005.8: Save classwork as draft
- FR-005.9: Edit and delete classwork items
- FR-005.10 (IMPROVEMENT): Search within classwork
- FR-005.11 (IMPROVEMENT): Topic filters and status filters
- FR-005.12 (IMPROVEMENT): Favourites and collections/folders
- FR-005.13: Attachment management (add, remove)

### FR-006: Assignment Creation
- FR-006.1: Title field (required)
- FR-006.2: Instructions field
- FR-006.3: Attachment management (add/remove files, links, videos)
- FR-006.4: Points configuration (number or ungraded)
- FR-006.5: Due date and due time
- FR-006.6: Topic assignment
- FR-006.7: Target class and audience selector (all students or selected students)
- FR-006.8: Individual document copies per student
- FR-006.9: Rubric creation and attachment
- FR-006.10: Save as draft
- FR-006.11: Schedule publishing
- FR-006.12: Assign/publish immediately
- FR-006.13: Edit, delete, reuse existing assignment

### FR-007: Student Assignment Submission
- FR-007.1: Open and read assignment instructions
- FR-007.2: Download/view teacher-provided attachments
- FR-007.3: Upload files (multiple supported types)
- FR-007.4: Save work in progress (draft)
- FR-007.5: Remove attachments before submission
- FR-007.6: Turn in (submit)
- FR-007.7: Unsubmit/reclaim when teacher and deadline policy permit
- FR-007.8: Add private comment to teacher
- FR-007.9: View class comment
- FR-007.10: View submission timestamp
- FR-007.11: View submission history (SubmissionVersion)
- FR-007.12: View returned feedback and grade
- FR-007.13: View rubric criteria
- FR-007.14: Mark as done (non-submission tasks)
- FR-007.15: Reliable upload with retry on failure

### FR-008: Teacher Grading
- FR-008.1: Student selector (navigate between submissions)
- FR-008.2: Submission status filter (assigned, missing, to review, graded, returned)
- FR-008.3: Attachment preview and download
- FR-008.4: Grade entry field
- FR-008.5: Feedback comment
- FR-008.6: Comment bank (insert reusable feedback)
- FR-008.7: Rubric scoring interface
- FR-008.8: Return work (with or without grade)
- FR-008.9: Next/Previous student navigation
- FR-008.10: Grade history view
- FR-008.11: Private comments between teacher and student
- FR-008.12: Teacher can only grade students in authorized class

### FR-009: Gradebook
- FR-009.1: Student rows × Assignment columns grid
- FR-009.2: Grade cells (editable)
- FR-009.3: Total points calculation
- FR-009.4: Weighted category grading
- FR-009.5: Grading settings (total points or weighted categories)
- FR-009.6: Sorting (by student name, grade, submission date)
- FR-009.7: Filtering (by assignment, status)
- FR-009.8: Grade export (CSV)
- FR-009.9: Returned grades display
- FR-009.10: Grade history per student per assignment
- FR-009.11: Explicit policy for missing/excused/ungraded (never auto-zero)
- FR-009.12 Formula: `Percentage = (Earned / Possible) × 100`
- FR-009.13 Formula: `Weighted = Σ(category_avg × category_weight)`

### FR-010: Examination System (IMPROVEMENT)
- FR-010.1: Question bank (create, edit, delete, tag)
- FR-010.2: Multiple-choice questions
- FR-010.3: Multiple-select questions
- FR-010.4: Short answer questions
- FR-010.5: Long answer questions
- FR-010.6: True/false questions
- FR-010.7: Randomize question order
- FR-010.8: Randomize answer options
- FR-010.9: Examination duration setting
- FR-010.10: Start and end time (server-enforced)
- FR-010.11: Autosave answers during exam
- FR-010.12: Timer display
- FR-010.13: Student submission at end of exam or timer expiry
- FR-010.14: Objective question auto-marking
- FR-010.15: Manual evaluation interface for subjective questions
- FR-010.16: Examination history
- FR-010.17: Results and score report
- FR-010.18: Question analysis (class performance per question)
- FR-010.19: Device clock must NOT control deadline; server timestamp is authoritative

### FR-011: Attendance
- FR-011.1: Create attendance session (by teacher)
- FR-011.2: Mark student present / absent / late
- FR-011.3: View attendance history per student
- FR-011.4: Student attendance summary
- FR-011.5: Class attendance reports
- FR-011.6: Teacher attendance management
- FR-011.7: Prevent unauthorized attendance modifications

### FR-012: Notifications
- FR-012.1: In-app notifications
- FR-012.2: Push notifications (FCM)
- FR-012.3: Notification categories: new assignment, upcoming deadline, missing assignment, new announcement, new comment, grade published, assignment returned, class invitation, examination, attendance updates
- FR-012.4 (IMPROVEMENT): Per-class notification settings
- FR-012.5 (IMPROVEMENT): Category selection per user
- FR-012.6 (IMPROVEMENT): Quiet hours
- FR-012.7 (IMPROVEMENT): Daily digest
- FR-012.8 (IMPROVEMENT): Priority notifications
- FR-012.9: Notification history
- FR-012.10: Read/unread status
- FR-012.11: No duplicate notifications (idempotent delivery)

### FR-013: Calendar
- FR-013.1: Monthly calendar view
- FR-013.2: Weekly calendar view
- FR-013.3: Upcoming deadlines list
- FR-013.4: Examination dates
- FR-013.5: Scheduled assignments
- FR-013.6: Class events
- FR-013.7: Clickable calendar events (opens detail)
- FR-013.8: Optional external calendar integration

### FR-014: Analytics & Reports (IMPROVEMENT)
- FR-014.1 (Student): Assignment completion rate, grade trends, missing work, attendance rate, examination performance
- FR-014.2 (Teacher): Class performance overview, student progress, submission status, missing assignments, question analysis, grade distribution
- FR-014.3 (Admin): Institution overview, course statistics, department statistics, user activity, audit summaries
- FR-014.4: All analytics calculated from actual database records
- FR-014.5: Grade distribution charts
- FR-014.6: Trend charts over time

### FR-015: Search
- FR-015.1: Global search across authorized classes, announcements, assignments, materials, topics
- FR-015.2: Indexed database queries with full-text search
- FR-015.3: Search results filtered by current user's authorization
- FR-015.4: Results must never expose unauthorized content

### FR-016: File Management
- FR-016.1: File upload (multiple file types)
- FR-016.2: File download (permission-controlled)
- FR-016.3: Attachment preview (in-app)
- FR-016.4: File metadata (name, size, type, hash, upload date)
- FR-016.5: File size limits (configurable per institution)
- FR-016.6: File type allow-list validation
- FR-016.7: File signature inspection (MIME sniffing beyond extension)
- FR-016.8: File integrity checking (SHA-256 hash)
- FR-016.9: Private storage (not publicly accessible URLs)
- FR-016.10: Permission-controlled download (server validates before serving)
- FR-016.11: Malware scanning (ClamAV or equivalent)

### FR-017: Institution & Academic Management
- FR-017.1: Institution CRUD
- FR-017.2: Department CRUD
- FR-017.3: Academic term management
- FR-017.4: Course/Class management
- FR-017.5: Section management
- FR-017.6: Roster management
- FR-017.7: Membership management
- FR-017.8: Enrollment workflow
- FR-017.9: Invitation management
- FR-017.10: Academic year management
- FR-017.11: Account suspension and activation
- FR-017.12: Audit logs (admin view)
- FR-017.13: Institution policies configuration
- FR-017.14: Reports

### FR-018: Guardian & Integration Management
- FR-018.1: Guardian relationship creation (via approved student link)
- FR-018.2: Guardian restricted progress summaries
- FR-018.3: Guardian view of missing work
- FR-018.4: Guardian view of upcoming deadlines
- FR-018.5: Guardian receive class activity summaries
- FR-018.6: Integration management for approved external services
- FR-018.7: Import/export workflows (standards-based)
- FR-018.8: Guardians must NOT receive unrestricted student or teacher access

---

## 4. Non-Functional Requirements

### NFR-001: Performance
- API response < 500ms for 95th percentile under normal load
- File upload supports up to 100MB (configurable)
- Pagination on all list endpoints

### NFR-002: Security (see PHASE 7)
- Argon2id password hashing
- RBAC + resource relationship checks
- Server-side authorization (never trust client)
- HTTPS + TLS 1.3
- Parameterized SQL queries only
- Append-only audit logs
- Deny by default

### NFR-003: Offline Support (IMPROVEMENT)
- Students: view cached materials, prepare drafts, queue uploads
- Teachers: prepare drafts, view cached info
- Sync status indicator
- WorkManager + Room for local queue
- Conflict handling on reconnect

### NFR-004: Accessibility
- Screen reader support (TalkBack)
- Proper content descriptions
- Accessible text sizes
- Keyboard navigation

### NFR-005: Compliance
- OWASP ASVS 5.0.0
- OWASP Top 10
- NIST SP 800-63B-4
- India DPDP Act 2023 and DPDP Rules 2025
- Modern TLS/IETF guidance

### NFR-006: Android Platform
- Min SDK: Android 8.0 (API 26) — broad device support
- Target SDK: Android 15 (API 35)
- Jetpack Compose + Material 3
- MVVM + Clean Architecture
- Kotlin Coroutines + Flow

---

## 5. Improvement Requirements (Mandatory — Pages 13–14)

| Original Limitation | Required Improvement | Must Preserve |
|---|---|---|
| Crowded Stream | Filters (announcements/deadlines/important) + pin notices | Stream and existing post types |
| Difficult Classwork navigation | Search, topic filters, status filters, favourites | Assignments, questions, materials, topics |
| Notification overload | Per-class categories, quiet hours, daily digest, priority alerts | Timely notifications |
| Limited exam controls | Native exam module: question banks, randomization, autosave, auto-marking, manual review | Ordinary assignments and quiz |
| Limited advanced analytics | Student progress, class trends, missing work, question analysis | Existing grades and feedback |
| Limited offline continuity | Local drafts + retry-safe upload queue + sync status | Server records authoritative |
| Ecosystem dependency | Standards-based export/import + optional integrations | Existing integrations |
| Limited customization | Themes, language, accessibility options | Simple default interface |
| Separate tools | Unified launch points + integration status | Do not misrepresent third-party |
| Institution workflow limits | Institution, department, course, section, term, roster management | Teacher-led classroom workflow |

---

## 6. Acceptance Tests (Mandatory — Page 15)

1. A student cannot read another student's private submission.
2. A student cannot change a grade by editing a request.
3. A teacher cannot access a class outside their authorization.
4. A user from Institution A cannot enumerate Institution B's records.
5. A guessed file URL does not expose a private file.
6. Expired sessions cannot perform actions.
7. Repeated submit requests do not create duplicate submissions.
8. A student cannot bypass a deadline by changing the device clock.
9. Grade changes are auditable (audit log entry created).
10. File uploads are validated and scanned.
11. Backup restoration is tested and works.
12. Existing workflows still work after new features are added.

---

## 7. Navigation Structure

Familiar classroom structure must be preserved:
```
STREAM | CLASSWORK | PEOPLE | GRADES
```
Core actions must remain obvious:
```
CREATE | ASSIGN | TURN IN | GRADE | RETURN
```
