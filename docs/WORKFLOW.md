# WORKFLOW.md — SmartClass LMS
> Complete lifecycle workflows for all roles and system processes

---

## 1. Student Workflow

```
1. Register / Sign In
   ├─ Open app → SplashScreen checks token validity
   ├─ Valid token → navigate to StudentDashboard
   └─ No/expired token → LoginScreen

2. Join a Class
   ├─ Dashboard: tap "Join class" (+)
   ├─ Enter class code  OR  open invitation link
   ├─ Backend: POST /classes/:id/join
   │   ├─ Verify class exists and is active
   │   ├─ Verify institution membership matches
   │   ├─ Create Enrollment record
   │   └─ Return class details
   └─ Navigate to ClassDetailScreen (Stream tab)

3. View Class Stream
   ├─ Open class card → ClassDetailScreen → Stream tab
   ├─ GET /classes/:id/announcements (paginated)
   ├─ View announcements, posts, attachments
   ├─ Comment (if class settings allow)
   └─ Filter: announcements | deadlines | important (improvement)

4. Access Classwork
   ├─ Classwork tab
   ├─ GET /classes/:id/classwork (paginated)
   ├─ Filter by topic / status / search
   ├─ Open assignment → AssignmentDetailScreen

5. Submit Assignment
   ├─ Open assignment
   ├─ Read instructions, download teacher attachments
   ├─ Add own attachments (file upload → POST /files/upload)
   ├─ Save draft (auto-save WorkManager)
   ├─ Turn in → POST /submissions/:sid/turn-in
   │   ├─ Backend validates: deadline not passed (server timestamp)
   │   ├─ Backend validates: enrollment in class
   │   ├─ Create SubmissionVersion record
   │   ├─ Update Submission.status = SUBMITTED
   │   └─ Trigger notification to teacher
   └─ View submission confirmation

6. View Grades & Feedback
   ├─ Grades tab → StudentGradeView
   ├─ See returned assignments with grade and comments
   ├─ View rubric scores
   └─ Track grade trend (analytics)

7. Attempt Examination
   ├─ Exam appears in Classwork at scheduled start time
   ├─ Tap to start → ExamAttemptScreen
   │   ├─ Backend: POST /exams/:eid/attempts
   │   ├─ Server records start_time, enforces window
   │   └─ Server returns randomized questions
   ├─ Answer questions (auto-save every 30s)
   ├─ Timer displays server-calculated remaining time
   ├─ Submit → POST /exam-attempts/:aid/submit
   │   ├─ Server validates within time window
   │   └─ Server auto-marks objective questions
   └─ View result when teacher releases

8. View Attendance
   ├─ Navigate to Attendance section
   ├─ GET /students/me/attendance-summary
   └─ View present/absent/late per session

9. Receive Notifications
   ├─ FCM push notification arrives
   ├─ Open app → NotificationCenterScreen
   ├─ Read notification (mark read)
   └─ Navigate to relevant content (assignment/grade/announcement)
```

---

## 2. Teacher Workflow

```
1. Register / Sign In (Teacher role assigned by admin or at registration)

2. Create Class
   ├─ Dashboard: tap "Create class"
   ├─ Fill: name, section, subject, room, description
   ├─ POST /classes
   ├─ System generates unique class code
   └─ Navigate to new ClassDetailScreen

3. Manage Class Members
   ├─ People tab
   ├─ Invite students (send invitation link or share class code)
   ├─ Invite co-teachers
   ├─ View pending invitations
   ├─ Mute/Remove students
   └─ Configure guardian summary

4. Post Announcement
   ├─ Stream tab → announcement composer
   ├─ Type content, add attachments, select audience
   ├─ Post immediately | Schedule | Save draft
   ├─ POST /classes/:id/announcements
   └─ Notification dispatched to enrolled students

5. Create Assignment
   ├─ Classwork tab → Create → Assignment
   ├─ Set title, instructions, attachments, points, due date
   ├─ Set topic, audience (all / selected students)
   ├─ Optional: add rubric, make individual copies
   ├─ Assign | Schedule | Save draft
   ├─ POST /classes/:id/assignments
   │   ├─ Assignment.status = DRAFT | ASSIGNED
   │   ├─ Create AssignmentAttachment records
   │   └─ Trigger notifications if ASSIGNED
   └─ Assignment visible in student Classwork

6. Grade Submissions
   ├─ Classwork → open assignment → View student work
   ├─ Filter by status (Assigned / Missing / To Review / Graded / Returned)
   ├─ Select student → GradingScreen
   ├─ Preview/download submitted files
   ├─ Enter grade, add comments, score rubric
   ├─ Return → PATCH /submissions/:sid/grade + POST /submissions/:sid/return
   │   ├─ Submission.status = RETURNED
   │   ├─ Grade record created with history
   │   ├─ AuditEvent created
   │   └─ Student notification dispatched
   └─ Next/Previous student

7. Manage Gradebook
   ├─ Grades tab → GradebookScreen
   ├─ View grid (students × assignments)
   ├─ Configure grading settings (total points / weighted)
   ├─ Export grades CSV
   └─ View grade history per cell

8. Create and Manage Exam
   ├─ Classwork → Create → Exam
   ├─ Set title, duration, start/end time
   ├─ Add questions from bank or create new
   ├─ Configure randomization, scoring
   ├─ Publish exam
   ├─ During exam: monitor attempt status
   ├─ After end: auto-mark objectives
   ├─ Manual evaluate long answers
   └─ Release results

9. Manage Attendance
   ├─ Create attendance session
   ├─ Mark each student: present / absent / late
   ├─ View class attendance report
   └─ View student summary

10. View Analytics
    ├─ Class analytics dashboard
    ├─ Submission rates, grade distributions, missing work
    └─ Question analysis (exam performance per question)
```

---

## 3. Administrator Workflow

```
1. Sign In (admin role)

2. Admin Dashboard
   ├─ Institution stats (total users, active classes, departments)
   ├─ Security events alert
   └─ Quick navigation to all admin modules

3. Institution Management
   ├─ Edit institution details
   ├─ Configure institution policies (class codes, file limits, etc.)
   └─ Manage departments

4. User Management
   ├─ List all institution users
   ├─ Search users
   ├─ View user profile and roles
   ├─ Assign/change roles
   ├─ Suspend account
   ├─ Activate account
   └─ All actions create AuditEvent

5. Academic Term Management
   ├─ Create academic year / term
   ├─ Archive completed terms
   └─ Associate classes with terms

6. Audit Log Review
   ├─ View all sensitive events
   │   (login attempts, grade changes, permission changes, file access, exports)
   ├─ Filter by date, user, event type
   └─ Export audit log

7. Reports
   ├─ Institution overview
   ├─ Course statistics
   ├─ Department statistics
   └─ User activity summary
```

---

## 4. Guardian Workflow

```
1. Guardian relationship established
   ├─ Admin or teacher approves guardian-student link
   ├─ GuardianRelationship created in DB
   └─ Guardian receives access token or login

2. Guardian Dashboard
   ├─ View linked student(s)
   ├─ View progress summaries
   │   ├─ Missing work list
   │   ├─ Upcoming deadlines
   │   └─ Recent class activity
   └─ Receive digest notifications

3. Restrictions
   ├─ Cannot view private submissions
   ├─ Cannot view other students' data
   └─ Cannot perform teacher/student actions
```

---

## 5. Assignment Lifecycle (State Machine)

```
States:
  DRAFT → PUBLISHED/ASSIGNED → IN_PROGRESS → SUBMITTED → TO_REVIEW → GRADED → RETURNED

Transitions:
  DRAFT          → PUBLISHED/ASSIGNED   (teacher publishes)
  PUBLISHED      → IN_PROGRESS          (student opens/starts work)
  IN_PROGRESS    → SUBMITTED            (student turns in)
  SUBMITTED      → TO_REVIEW            (system/teacher opens submission)
  TO_REVIEW      → GRADED               (teacher enters grade)
  GRADED         → RETURNED             (teacher returns)

Additional branches:
  SUBMITTED      → RECLAIMED/UNSUBMITTED  (if teacher/policy permits)
  ASSIGNED       → MISSING               (deadline passed, no submission)
  RETURNED       → RESUBMITTED           (if resubmission allowed)

Rules:
  - All transitions validated SERVER-SIDE
  - Client cannot directly set status field
  - MISSING status computed by scheduled job (not by client)
  - Audit event created on: GRADED, RETURNED
```

---

## 6. Examination Lifecycle

```
1. Teacher creates exam (status: DRAFT)
2. Teacher configures questions, duration, start/end time
3. Teacher publishes (status: SCHEDULED or ACTIVE)
4. At server-recorded start_time: exam becomes available to students
5. Student opens exam → ExamAttempt created (status: IN_PROGRESS)
6. Auto-save answers every 30 seconds (idempotent PATCH)
7. Student submits OR timer expires → ExamAttempt.status = SUBMITTED
   - Server validates: within time window (server clock, not device)
8. Auto-marking: MCQ, True/False, Multiple-select questions scored
9. Teacher reviews long/short answer questions manually
10. Teacher releases results → ExamAttempt.status = RETURNED
11. Students view results and feedback
```

---

## 7. Notification Lifecycle

```
1. Triggering Event (e.g., assignment published, grade returned)
2. Event-driven job queued (Bull/BullMQ)
3. Job processor:
   a. Determine target recipients (class enrollment)
   b. Check each recipient's notification preferences
      - Is category enabled?
      - Is it quiet hours?
      - Is daily digest preferred?
   c. Create Notification record(s) in DB
   d. For immediate delivery:
      - Send FCM push to registered device tokens
      - Send email (if enabled)
   e. For daily digest:
      - Accumulate in digest queue
      - Send at scheduled digest time
4. Idempotency check: prevent duplicate notifications per event
5. Notification appears in NotificationCenterScreen
6. User marks read → PATCH /notifications/:nid/read
```

---

## 8. File Upload Lifecycle

```
1. User selects file → Android file picker
2. Client: validate file extension (allow-list)
3. Client: check file size limit (UI feedback)
4. Upload: POST /files/upload (multipart/form-data)
5. Server: validate MIME type (file signature inspection)
6. Server: validate file size
7. Server: compute SHA-256 hash
8. Server: scan with ClamAV (async job)
9. Server: store in private object storage with random key
10. Server: create FileObject record
    { id, originalName, mimeType, size, sha256Hash, storageKey, uploadedBy, status: PENDING_SCAN }
11. After scan completes:
    - CLEAN → FileObject.status = AVAILABLE
    - INFECTED → FileObject.status = QUARANTINED, alert admin
12. File download: GET /files/:fid/download
    a. Verify user is authorized to access file
    b. Generate time-limited pre-signed URL or stream from storage
    c. Never expose permanent public URL
```

---

## 9. Sync / Offline Queue Lifecycle

```
1. Network unavailable detected (ConnectivityManager)
2. User works offline:
   - View cached content (Room database)
   - Create/edit drafts (saved to Room)
   - Queue uploads (WorkManager constraints: network required)
3. Network restored:
   a. WorkManager executes pending work requests
   b. Conflict check: compare local timestamp vs server
   c. If conflict: surface conflict to user
   d. Upload pending files
   e. Sync local state changes to server
   f. Update local Room cache with server response
4. Sync status displayed (synced / syncing / failed)
5. Failed sync: retry with exponential backoff
6. Server records always authoritative for grades, deadlines, permissions
```
