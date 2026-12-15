import { PermissionCategory, PermissionScope } from '../../database/entities/rbac.entity';
import { RoleName } from '../../database/entities/user-role.entity';

export interface RoleDefinition {
  code: RoleName;
  displayName: string;
  description: string;
  scopeLevel: PermissionScope;
}

export interface PermissionDefinition {
  code: string;
  category: PermissionCategory;
  description: string;
  scopeLevel: PermissionScope;
  isSensitive?: boolean;
}

export const SYSTEM_ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: RoleName.PLATFORM_SUPER_ADMIN,
    displayName: 'Platform Super Admin',
    description: 'Platform-wide governance across all schools/institutions, global RBAC policy, and tenant provisioning.',
    scopeLevel: PermissionScope.PLATFORM,
  },
  {
    code: RoleName.ADMIN,
    displayName: 'School/College Administrator',
    description: 'Manages users, departments, classes, reports, and role permission overrides within their own institution.',
    scopeLevel: PermissionScope.INSTITUTION,
  },
  {
    code: RoleName.TEACHER,
    displayName: 'Teacher',
    description: 'Creates and manages assigned/owned classrooms, assignments, grading, exams, attendance, and student moderation.',
    scopeLevel: PermissionScope.CLASSROOM,
  },
  {
    code: RoleName.CO_TEACHER,
    displayName: 'Co-Teacher',
    description: 'Assists in assigned classrooms with teaching, coursework evaluation, attendance, and moderation.',
    scopeLevel: PermissionScope.CLASSROOM,
  },
  {
    code: RoleName.STUDENT,
    displayName: 'Student',
    description: 'Participates in enrolled classrooms, submits coursework, takes exams, and monitors personal academic progress.',
    scopeLevel: PermissionScope.CLASSROOM,
  },
  {
    code: RoleName.GUARDIAN,
    displayName: 'Parent/Guardian',
    description: 'Monitors approved linked children’s deadlines, missing coursework, attendance summaries, and class activity.',
    scopeLevel: PermissionScope.LINKED_CHILDREN,
  },
];

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // 1. User Management
  { code: 'users.view', category: PermissionCategory.USER_MANAGEMENT, description: 'View institution user directory and profiles', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'users.create', category: PermissionCategory.USER_MANAGEMENT, description: 'Provision new institution user accounts', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'users.edit', category: PermissionCategory.USER_MANAGEMENT, description: 'Edit user profiles and status', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'users.delete', category: PermissionCategory.USER_MANAGEMENT, description: 'Suspend or deactivate user accounts', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'users.roles.assign', category: PermissionCategory.USER_MANAGEMENT, description: 'Assign or revoke institutional user roles', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },

  // 2. Classroom Management
  { code: 'classrooms.view', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'View assigned or institution classrooms', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'classrooms.create', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Create new classrooms', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'classrooms.join', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Join classrooms via code or invite', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'classrooms.edit', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Update classroom settings, stream rules, and metadata', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'classrooms.archive', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Archive or restore owned classrooms', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'classrooms.delete', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Permanently delete owned classrooms', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'classrooms.members.manage', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Invite, promote, or remove classroom members', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'classrooms.members.add', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Add students directly into classrooms', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'classrooms.members.remove', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Remove students from classrooms', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'classrooms.code.manage', category: PermissionCategory.CLASSROOM_MANAGEMENT, description: 'Reset or toggle classroom join codes', scopeLevel: PermissionScope.CLASSROOM },

  // 3. Assignment Management
  { code: 'assignments.view', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'View classwork, assignments, topics, and rubrics', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'assignments.create', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Create assignments, quizzes, and topics', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'assignments.edit', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Edit classwork details, schedules, and extensions', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'assignments.delete', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Archive or delete classwork items', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'assignments.submit', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Save drafts and turn in student work', scopeLevel: PermissionScope.SELF },
  { code: 'assignments.resubmit', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Resubmit assignments after returning or unsubmitting', scopeLevel: PermissionScope.SELF },
  { code: 'assignments.evaluate', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Grade submissions, apply rubrics, and return student work', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'grades.publish', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Publish final marks and release student grades', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'rubrics.manage', category: PermissionCategory.ASSIGNMENT_MANAGEMENT, description: 'Create and update grading rubrics', scopeLevel: PermissionScope.CLASSROOM },

  // 4. Attendance Management
  { code: 'attendance.view', category: PermissionCategory.ATTENDANCE_MANAGEMENT, description: 'View class or personal attendance records', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'attendance.mark', category: PermissionCategory.ATTENDANCE_MANAGEMENT, description: 'Create attendance sessions and mark student attendance', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'attendance.edit', category: PermissionCategory.ATTENDANCE_MANAGEMENT, description: 'Modify previously recorded attendance statuses', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },

  // 5. Academic Management
  { code: 'academics.view', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'View departments, academic terms, timetable, and calendar', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'academics.departments.manage', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'Create or remove academic departments', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'academics.terms.manage', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'Create or activate academic terms and holidays', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'academics.timetable.manage', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'Schedule and edit class timetable slots', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'academics.exams.manage', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'Manage question bank, timed exams, and result release', scopeLevel: PermissionScope.CLASSROOM, isSensitive: true },
  { code: 'academics.exams.take', category: PermissionCategory.ACADEMIC_MANAGEMENT, description: 'Attempt timed exams and autosave answers', scopeLevel: PermissionScope.SELF },

  // 6. Messaging
  { code: 'messages.view', category: PermissionCategory.MESSAGING, description: 'Read stream announcements and comments', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.post', category: PermissionCategory.MESSAGING, description: 'Publish announcements or stream messages', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.comment', category: PermissionCategory.MESSAGING, description: 'Participate in classroom discussions and comments', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.edit.own', category: PermissionCategory.MESSAGING, description: 'Edit own classroom posts or messages', scopeLevel: PermissionScope.SELF },
  { code: 'messages.delete.own', category: PermissionCategory.MESSAGING, description: 'Delete own classroom posts or comments', scopeLevel: PermissionScope.SELF },
  { code: 'messages.teachers', category: PermissionCategory.MESSAGING, description: 'Send direct or private messages to teachers', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.classmates', category: PermissionCategory.MESSAGING, description: 'Message classmates inside enrolled groups', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.parents', category: PermissionCategory.MESSAGING, description: 'Send direct messages and updates to linked parents', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.moderate', category: PermissionCategory.MESSAGING, description: 'Pin, edit, or mute student messaging in classroom stream', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'messages.delete', category: PermissionCategory.MESSAGING, description: 'Delete announcements or comments in assigned classes', scopeLevel: PermissionScope.CLASSROOM },

  // 7. Study Materials
  { code: 'materials.view', category: PermissionCategory.STUDY_MATERIALS, description: 'View and search course study materials', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'materials.upload', category: PermissionCategory.STUDY_MATERIALS, description: 'Upload encrypted files, media, and chunked videos', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'materials.download', category: PermissionCategory.STUDY_MATERIALS, description: 'Download or stream authorized course files', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'materials.delete', category: PermissionCategory.STUDY_MATERIALS, description: 'Delete uploaded study materials or files', scopeLevel: PermissionScope.SELF },

  // 8. Live Classes
  { code: 'live_classes.view', category: PermissionCategory.LIVE_CLASSES, description: 'View classroom live meeting links', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'live_classes.join', category: PermissionCategory.LIVE_CLASSES, description: 'Join real-time stream updates and live class sessions', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'live_classes.manage', category: PermissionCategory.LIVE_CLASSES, description: 'Configure and manage classroom live meeting links', scopeLevel: PermissionScope.CLASSROOM },

  // 9. Parent Access
  { code: 'parent.links.view', category: PermissionCategory.PARENT_ACCESS, description: 'View pending or approved parent-student links', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.links.request', category: PermissionCategory.PARENT_ACCESS, description: 'Request guardian link to a student account', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.links.approve', category: PermissionCategory.PARENT_ACCESS, description: 'Approve or revoke parent-student links', scopeLevel: PermissionScope.SELF, isSensitive: true },
  { code: 'parent.progress.view', category: PermissionCategory.PARENT_ACCESS, description: 'View linked children missing work, deadlines, and activity', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.attendance.view', category: PermissionCategory.PARENT_ACCESS, description: 'View linked children attendance records', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.marks.view', category: PermissionCategory.PARENT_ACCESS, description: 'View linked children marks and exam scores', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.assignments.view', category: PermissionCategory.PARENT_ACCESS, description: 'View linked children assignment status and deadlines', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.feedback.view', category: PermissionCategory.PARENT_ACCESS, description: 'View teacher feedback for linked children', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.messages.teachers', category: PermissionCategory.PARENT_ACCESS, description: 'Message teachers regarding linked children', scopeLevel: PermissionScope.LINKED_CHILDREN },
  { code: 'parent.reports.download', category: PermissionCategory.PARENT_ACCESS, description: 'Download linked children progress reports', scopeLevel: PermissionScope.LINKED_CHILDREN },

  // 10. Reports and Analytics
  { code: 'reports.view', category: PermissionCategory.REPORTS_ANALYTICS, description: 'View personal academic analytics and progress reports', scopeLevel: PermissionScope.SELF },
  { code: 'reports.class.view', category: PermissionCategory.REPORTS_ANALYTICS, description: 'View classroom analytics, gradebook, and student progress', scopeLevel: PermissionScope.CLASSROOM },
  { code: 'reports.institution.view', category: PermissionCategory.REPORTS_ANALYTICS, description: 'View institution-wide dashboard and analytics', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'reports.export', category: PermissionCategory.REPORTS_ANALYTICS, description: 'Export classroom gradebooks and reports as CSV', scopeLevel: PermissionScope.CLASSROOM },

  // 11. Notifications
  { code: 'notifications.view', category: PermissionCategory.NOTIFICATIONS, description: 'Read personal notifications and register push tokens', scopeLevel: PermissionScope.SELF },
  { code: 'notifications.settings.manage', category: PermissionCategory.NOTIFICATIONS, description: 'Manage quiet hours, push, email, and daily digest settings', scopeLevel: PermissionScope.SELF },
  { code: 'notifications.broadcast', category: PermissionCategory.NOTIFICATIONS, description: 'Send test or institutional notification dispatches', scopeLevel: PermissionScope.INSTITUTION },

  // 12. Security and Privacy
  { code: 'security.audit.view', category: PermissionCategory.SECURITY_PRIVACY, description: 'View immutable security and permission audit logs', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'security.sessions.manage', category: PermissionCategory.SECURITY_PRIVACY, description: 'Inspect and revoke active login sessions', scopeLevel: PermissionScope.SELF },
  { code: 'security.mfa.manage', category: PermissionCategory.SECURITY_PRIVACY, description: 'Configure TOTP MFA credentials', scopeLevel: PermissionScope.SELF },
  { code: 'security.data.export', category: PermissionCategory.SECURITY_PRIVACY, description: 'Export personal academic archive or deactivate account', scopeLevel: PermissionScope.SELF },
  { code: 'security.firestore.recovery', category: PermissionCategory.SECURITY_PRIVACY, description: 'Trigger Cloud Firestore backup and disaster recovery restore', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'permissions.manage', category: PermissionCategory.SECURITY_PRIVACY, description: 'View and customize role permissions within authorized scope', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },

  // 13. Institution Settings & Platform Super Admin Governance
  { code: 'institutions.view', category: PermissionCategory.INSTITUTION_SETTINGS, description: 'View institution details and configuration', scopeLevel: PermissionScope.INSTITUTION },
  { code: 'institutions.create', category: PermissionCategory.INSTITUTION_SETTINGS, description: 'Provision new schools/colleges across the platform', scopeLevel: PermissionScope.PLATFORM, isSensitive: true },
  { code: 'institutions.edit', category: PermissionCategory.INSTITUTION_SETTINGS, description: 'Update institution profile, domain, and status', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'institutions.settings.manage', category: PermissionCategory.INSTITUTION_SETTINGS, description: 'Manage institutional academic & security policies', scopeLevel: PermissionScope.INSTITUTION, isSensitive: true },
  { code: 'platform.dashboard.view', category: PermissionCategory.REPORTS_ANALYTICS, description: 'View cross-platform telemetry, user metrics, and recent activities', scopeLevel: PermissionScope.PLATFORM, isSensitive: true },
  { code: 'platform.users.manage', category: PermissionCategory.USER_MANAGEMENT, description: 'Manage school administrators, super admins, and security alerts across the platform', scopeLevel: PermissionScope.PLATFORM, isSensitive: true },
  { code: 'platform.settings.manage', category: PermissionCategory.INSTITUTION_SETTINGS, description: 'Configure global platform, registration, security, notification, and subscription settings', scopeLevel: PermissionScope.PLATFORM, isSensitive: true },
  { code: 'platform.audit.view', category: PermissionCategory.SECURITY_PRIVACY, description: 'View platform-wide immutable audit logs across all institutions', scopeLevel: PermissionScope.PLATFORM, isSensitive: true },
];

const ALL_CODES = PERMISSION_CATALOG.map((p) => p.code);

const TEACHER_PERMISSIONS: string[] = [
  'classrooms.view',
  'classrooms.create',
  'classrooms.join',
  'classrooms.edit',
  'classrooms.archive',
  'classrooms.delete',
  'classrooms.members.manage',
  'classrooms.members.add',
  'classrooms.members.remove',
  'classrooms.code.manage',
  'assignments.view',
  'assignments.create',
  'assignments.edit',
  'assignments.delete',
  'assignments.evaluate',
  'grades.publish',
  'rubrics.manage',
  'attendance.view',
  'attendance.mark',
  'attendance.edit',
  'academics.view',
  'academics.timetable.manage',
  'academics.exams.manage',
  'messages.view',
  'messages.post',
  'messages.comment',
  'messages.parents',
  'messages.moderate',
  'messages.delete',
  'materials.view',
  'materials.upload',
  'materials.download',
  'materials.delete',
  'live_classes.view',
  'live_classes.join',
  'live_classes.manage',
  'parent.links.approve',
  'reports.view',
  'reports.class.view',
  'reports.export',
  'notifications.view',
  'notifications.settings.manage',
  'security.sessions.manage',
  'security.mfa.manage',
  'security.data.export',
  'institutions.view',
];

const ADMIN_PERMISSIONS: string[] = ALL_CODES.filter(
  (c) => c !== 'institutions.create' && !c.startsWith('platform.'),
);

const STUDENT_PERMISSIONS: string[] = [
  'classrooms.view',
  'classrooms.join',
  'assignments.view',
  'assignments.submit',
  'assignments.resubmit',
  'attendance.view',
  'academics.view',
  'academics.exams.take',
  'messages.view',
  'messages.post',
  'messages.comment',
  'messages.edit.own',
  'messages.delete.own',
  'messages.teachers',
  'messages.classmates',
  'materials.view',
  'materials.download',
  'live_classes.view',
  'live_classes.join',
  'parent.links.view',
  'parent.links.approve',
  'reports.view',
  'notifications.view',
  'notifications.settings.manage',
  'security.sessions.manage',
  'security.mfa.manage',
  'security.data.export',
  'institutions.view',
];

const GUARDIAN_PERMISSIONS: string[] = [
  'academics.view',
  'parent.links.view',
  'parent.links.request',
  'parent.progress.view',
  'parent.attendance.view',
  'parent.marks.view',
  'parent.assignments.view',
  'parent.feedback.view',
  'parent.messages.teachers',
  'parent.reports.download',
  'notifications.view',
  'notifications.settings.manage',
  'security.sessions.manage',
  'security.mfa.manage',
  'security.data.export',
  'institutions.view',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  [RoleName.PLATFORM_SUPER_ADMIN]: ALL_CODES,
  [RoleName.ADMIN]: ADMIN_PERMISSIONS,
  [RoleName.TEACHER]: TEACHER_PERMISSIONS,
  [RoleName.CO_TEACHER]: TEACHER_PERMISSIONS.filter((c) => c !== 'classrooms.delete'),
  [RoleName.STUDENT]: STUDENT_PERMISSIONS,
  [RoleName.GUARDIAN]: GUARDIAN_PERMISSIONS,
};
