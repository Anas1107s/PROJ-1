import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import {
  CreateAnnouncementDto,
  StreamService,
  UpdateAnnouncementDto,
} from '../modules/stream/stream.service';
import { CreateClassDto, JoinClassByCodeDto, UpdateClassDto } from '../modules/classes/dto/classes.dto';
import { ReportAbuseDto } from '../modules/classes/classes.controller';
import { ClassesService } from '../modules/classes/classes.service';
import {
  AcceptInvitationDto,
  BulkMuteDto,
  CreateInvitationDto,
  MuteMemberDto,
} from '../modules/enrollments/enrollments.service';
import {
  BookmarkDto,
  CreateAssignmentDto,
  CreateTopicDto,
  GrantExtensionDto,
  UpdateAssignmentDto,
} from '../modules/assignments/dto/assignments.dto';
import { AssignmentsService } from '../modules/assignments/assignments.service';
import { CreateRubricDto } from '../modules/rubrics/rubrics.service';
import {
  SaveSubmissionDraftDto,
  SubmissionsService,
  TurnInSubmissionDto,
} from '../modules/submissions/submissions.service';
import {
  CreateCommentBankDto,
  EnterGradeDto,
  ReturnSubmissionDto,
  UpdateGradingSettingsDto,
} from '../modules/grading/grading.service';
import { AutosaveAnswerDto, CreateExamDto, CreateQuestionDto } from '../modules/exams/exams.service';
import { CreateAttendanceSessionDto, RecordAttendanceDto } from '../modules/attendance/attendance.service';
import {
  NotificationsService,
  RegisterFcmTokenDto,
  UpdateNotificationSettingDto,
} from '../modules/notifications/notifications.service';
import {
  CreateTimetableSlotDto,
  TimetableService,
  UpdateTimetableSlotDto,
} from '../modules/timetable/timetable.service';
import { CreateInstitutionUserDto } from '../modules/admin/admin.service';
import { CreateAcademicTermDto, CreateDepartmentDto } from '../modules/institutions/institutions.service';
import { UpdateProfileDto } from '../modules/users/users.service';
import { GuardianConsentDto } from '../modules/guardian/guardian.service';
import { PostStatus } from '../database/entities/announcement.entity';
import { AssignmentStatus, AssignmentType } from '../database/entities/assignment.entity';
import { ClassStatus } from '../database/entities/course.entity';
import { SubmissionStatus } from '../database/entities/submission.entity';
import { TimetableStatus } from '../database/entities/timetable-slot.entity';
import { RoleName } from '../database/entities/user-role.entity';

describe('ValidationPipe DTO & Null-Default PATCH Audit', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });

  const uuid = '11111111-1111-4111-8111-111111111111';
  const iso = '2026-12-12T10:00:00Z';

  it('accepts clean Android JSON payloads across all create, join, post, grade, exam, attendance, and settings DTOs', async () => {
    const validCases: Array<[string, any, Record<string, any>]> = [
      [
        'CreateAnnouncementDto with AttachmentInputDto',
        CreateAnnouncementDto,
        {
          content: 'Welcome to class',
          status: 'PUBLISHED',
          isPinned: false,
          isImportant: false,
          scheduledAt: null,
          attachments: [
            {
              fileObjectId: uuid,
              url: null,
              attachmentType: 'FILE',
              displayName: 'syllabus.pdf',
            },
          ],
        },
      ],
      [
        'UpdateAnnouncementDto partial',
        UpdateAnnouncementDto,
        { content: 'Edited', status: null, isPinned: null, isImportant: null },
      ],
      [
        'CreateClassDto',
        CreateClassDto,
        { name: 'Mathematics 101', section: null, subject: null, room: null, description: null, meetingLink: null },
      ],
      [
        'UpdateClassDto partial status=ACTIVE',
        UpdateClassDto,
        {
          name: null,
          section: null,
          subject: null,
          room: null,
          description: null,
          meetingLink: null,
          streamPermission: null,
          showClassworkOnStream: null,
          guardianSummariesEnabled: null,
          showDeletedItemsToTeachers: null,
          codeEnabled: null,
          gradingMode: null,
          missingWorkPolicy: null,
          status: 'ACTIVE',
        },
      ],
      ['JoinClassByCodeDto', JoinClassByCodeDto, { classCode: 'AATCLQM' }],
      ['ReportAbuseDto', ReportAbuseDto, { reason: 'Spam link' }],
      ['CreateInvitationDto link token', CreateInvitationDto, { email: null, role: 'STUDENT' }],
      ['AcceptInvitationDto', AcceptInvitationDto, { token: 'abc123' }],
      ['MuteMemberDto', MuteMemberDto, { isMuted: true }],
      ['BulkMuteDto', BulkMuteDto, { studentIds: [uuid], isMuted: true }],
      ['CreateTopicDto', CreateTopicDto, { name: 'Unit 1', position: 0 }],
      [
        'CreateAssignmentDto with AttachmentInputDto',
        CreateAssignmentDto,
        {
          type: 'ASSIGNMENT',
          title: 'HW 1',
          instructions: null,
          points: 100,
          dueAt: iso,
          scheduledAt: null,
          status: 'PUBLISHED',
          topicId: null,
          rubricId: null,
          assignToAll: true,
          targetStudentIds: null,
          individualCopies: false,
          questionOptions: null,
          attachments: [{ fileObjectId: uuid, url: null, attachmentType: 'FILE', displayName: 'hw.pdf' }],
        },
      ],
      [
        'UpdateAssignmentDto',
        UpdateAssignmentDto,
        { title: 'HW 1b', instructions: null, points: null, dueAt: null, scheduledAt: null, status: 'PUBLISHED', topicId: null, rubricId: null },
      ],
      ['BookmarkDto', BookmarkDto, { folderName: null, isFavourite: null }],
      ['GrantExtensionDto', GrantExtensionDto, { studentId: uuid, extendedDueAt: iso, reason: null }],
      [
        'CreateRubricDto without ids',
        CreateRubricDto,
        {
          title: 'Essay',
          criteria: [
            {
              title: 'Clarity',
              description: null,
              maxPoints: 50,
              levels: [{ title: 'Exemplary', description: null, points: 50 }],
            },
          ],
        },
      ],
      [
        'SaveSubmissionDraftDto with null expectedVersion',
        SaveSubmissionDraftDto,
        { textResponse: 'draft', fileObjectIds: null, expectedVersion: null, expectedAssignmentUpdatedAt: null },
      ],
      [
        'TurnInSubmissionDto',
        TurnInSubmissionDto,
        { textResponse: null, fileObjectIds: null, markAsDone: true, idempotencyKey: uuid, expectedVersion: 1, expectedAssignmentUpdatedAt: iso },
      ],
      [
        'EnterGradeDto',
        EnterGradeDto,
        { earnedPoints: 90, isExcused: false, changeReason: null, rubricScores: [{ criterionId: uuid, levelId: null, score: 90 }] },
      ],
      ['ReturnSubmissionDto', ReturnSubmissionDto, { withoutGrade: false }],
      [
        'UpdateGradingSettingsDto',
        UpdateGradingSettingsDto,
        { gradingMode: 'TOTAL_POINTS', missingWorkPolicy: 'EXPLICIT_ZERO_BY_TEACHER' },
      ],
      ['CreateCommentBankDto', CreateCommentBankDto, { content: 'Great structure' }],
      [
        'CreateQuestionDto without option ids',
        CreateQuestionDto,
        {
          type: 'MCQ',
          content: '2 + 2 = ?',
          explanation: null,
          points: 5,
          options: [
            { content: '4', isCorrect: true },
            { content: '5', isCorrect: false },
          ],
        },
      ],
      [
        'CreateExamDto',
        CreateExamDto,
        {
          title: 'Quiz 1',
          instructions: null,
          durationMinutes: 30,
          startsAt: iso,
          endsAt: '2026-12-19T10:00:00Z',
          randomizeQuestions: true,
          randomizeOptions: true,
          publishNow: true,
          questionIds: [uuid],
        },
      ],
      ['AutosaveAnswerDto', AutosaveAnswerDto, { questionId: uuid, selectedOptions: [uuid], textAnswer: null }],
      ['CreateAttendanceSessionDto', CreateAttendanceSessionDto, { title: null, sessionDate: '2026-12-11' }],
      [
        'RecordAttendanceDto without record ids',
        RecordAttendanceDto,
        { records: [{ studentId: uuid, status: 'PRESENT', note: null }] },
      ],
      [
        'UpdateNotificationSettingDto without id',
        UpdateNotificationSettingDto,
        {
          courseId: null,
          category: null,
          pushEnabled: true,
          emailEnabled: true,
          quietStart: '22:00',
          quietEnd: '07:00',
          dailyDigest: false,
        },
      ],
      ['RegisterFcmTokenDto', RegisterFcmTokenDto, { token: 'fcm-123', deviceId: null, platform: 'ANDROID' }],
      [
        'CreateTimetableSlotDto',
        CreateTimetableSlotDto,
        { dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: null, subject: null, note: null },
      ],
      [
        'UpdateTimetableSlotDto partial',
        UpdateTimetableSlotDto,
        { dayOfWeek: null, startTime: null, endTime: null, room: null, status: 'CANCELLED', note: null },
      ],
      [
        'CreateInstitutionUserDto',
        CreateInstitutionUserDto,
        { email: 'student@school.edu', password: 'Password123!', displayName: 'Student Name', role: 'STUDENT' },
      ],
      ['CreateDepartmentDto', CreateDepartmentDto, { name: 'Science', code: null }],
      ['CreateAcademicTermDto', CreateAcademicTermDto, { name: 'Fall 2026', startDate: '2026-09-01', endDate: '2026-12-20', isActive: false }],
      ['UpdateProfileDto', UpdateProfileDto, { displayName: 'Deva', phone: null, avatarUrl: null }],
      ['GuardianConsentDto', GuardianConsentDto, { decision: 'APPROVED' }],
    ];

    for (const [label, dtoClass, payload] of validCases) {
      let transformed: unknown;
      try {
        transformed = await pipe.transform(payload, { type: 'body', metatype: dtoClass });
      } catch (err) {
        throw new Error(`${label} failed ValidationPipe: ${String(err)}`);
      }
      expect(transformed).toBeDefined();
    }
  });

  it('rejects extraneous id fields when forbidNonWhitelisted is active', async () => {
    await expect(
      pipe.transform(
        {
          content: 'hi',
          attachments: [{ id: null, fileObjectId: uuid, attachmentType: 'FILE', displayName: 'a.jpg' }],
        },
        { type: 'body', metatype: CreateAnnouncementDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('safely ignores null optional fields on PATCH methods instead of crashing .trim() or overwriting NOT NULL columns', async () => {
    const teacherUser = {
      id: 'teacher-1',
      email: 't@school.edu',
      displayName: 'Teacher One',
      institutionId: 'inst-1',
      roles: [RoleName.TEACHER],
      sessionId: 'sess-1',
      isActive: true,
    };

    const studentUser = {
      id: 'stu-1',
      email: 's@school.edu',
      displayName: 'Student One',
      institutionId: 'inst-1',
      roles: [RoleName.STUDENT],
      sessionId: 'sess-2',
      isActive: true,
    };

    // 1. StreamService.updateAnnouncement with null booleans/status
    const ann: any = {
      id: 'ann-1',
      courseId: 'c-1',
      authorId: 'teacher-1',
      content: 'Old',
      isPinned: false,
      isImportant: true,
      status: PostStatus.PUBLISHED,
      scheduledAt: null,
    };
    const annRepo = { findOne: async () => ann, save: async (x: any) => x };
    const streamSvc = new StreamService(
      {} as any,
      {} as any,
      { log: async () => {} } as any,
      { emitCourseEvent: () => {} } as any,
      annRepo as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: async () => ({ role: 'TEACHER' }) } as any,
      {} as any,
    );
    const updatedAnn = await streamSvc.updateAnnouncement('c-1', 'ann-1', teacherUser, {
      content: ' New content ',
      status: null as any,
      isPinned: null as any,
      isImportant: null as any,
    });
    expect(updatedAnn.content).toBe('New content');
    expect(updatedAnn.status).toBe(PostStatus.PUBLISHED);
    expect(updatedAnn.isImportant).toBe(true);

    // 2. ClassesService.updateClass restoring archived class with null fields
    const course: any = {
      id: 'c-1',
      institutionId: 'inst-1',
      ownerId: 'teacher-1',
      name: 'Physics',
      status: ClassStatus.ARCHIVED,
      codeEnabled: true,
      streamPermission: 'STUDENTS_CAN_COMMENT',
    };
    const classesSvc = new ClassesService(
      {} as any,
      { log: async () => {} } as any,
      { findOne: async () => course, save: async (x: any) => x } as any,
      { findOne: async () => ({ role: 'TEACHER' }) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const restored = await classesSvc.updateClass('c-1', teacherUser, {
      name: null as any,
      status: ClassStatus.ACTIVE,
      codeEnabled: null as any,
      streamPermission: null as any,
    });
    expect(restored.name).toBe('Physics');
    expect(restored.status).toBe(ClassStatus.ACTIVE);
    expect(restored.codeEnabled).toBe(true);

    // 3. AssignmentsService.updateAssignment with title: null (does not crash .trim())
    const assign: any = {
      id: 'a-1',
      courseId: 'c-1',
      title: 'Lab 1',
      status: AssignmentStatus.PUBLISHED,
      type: AssignmentType.ASSIGNMENT,
      dueAt: new Date(),
      updatedAt: new Date(),
      contentHistory: [],
    };
    const assignSvc = new AssignmentsService(
      {} as any,
      {} as any,
      { log: async () => {} } as any,
      { findOne: async () => assign, save: async (x: any) => x } as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: async () => course } as any,
      { findOne: async () => ({ role: 'TEACHER' }) } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const updatedAssign = await assignSvc.updateAssignment('c-1', 'a-1', teacherUser, {
      title: null as any,
      dueAt: null,
      status: null as any,
    });
    expect(updatedAssign.title).toBe('Lab 1');
    expect(updatedAssign.dueAt).toBeNull();
    expect(updatedAssign.status).toBe(AssignmentStatus.PUBLISHED);

    // 4. SubmissionsService.saveDraft with expectedVersion: null (does not falsely throw 409)
    const sub: any = {
      id: 's-1',
      assignmentId: 'a-1',
      studentId: 'stu-1',
      status: SubmissionStatus.ASSIGNED,
      version: 1,
    };
    const mockManager = {
      findOne: async () => sub,
      save: async (x: any) => x,
    };
    const subSvc = new SubmissionsService(
      { transaction: async (cb: any) => cb(mockManager) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: async () => ({ ...assign, course: { institutionId: 'inst-1' } }) } as any,
      { findOne: async () => ({ role: 'STUDENT' }) } as any,
      {} as any,
      {} as any,
    );
    await expect(
      subSvc.saveDraft('c-1', 'a-1', studentUser, {
        textResponse: 'My answer',
        expectedVersion: null as any,
      }),
    ).resolves.toBeDefined();

    // 5. TimetableService.updateSlot with room/subject/note = null (does not crash .trim())
    const slot: any = {
      id: 'slot-1',
      courseId: 'c-1',
      institutionId: 'inst-1',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:00',
      room: 'Room 101',
      subject: 'Physics',
      status: TimetableStatus.SCHEDULED,
      note: 'Bring lab coat',
    };
    const ttSvc = new TimetableService(
      { findOne: async () => slot, find: async () => [], save: async (x: any) => x } as any,
      { findOne: async () => course } as any,
      { findOne: async () => ({ role: 'TEACHER' }) } as any,
      { log: async () => {} } as any,
    );
    const cancelledSlot = await ttSvc.updateSlot('slot-1', teacherUser, {
      room: null as any,
      subject: null as any,
      note: null as any,
      status: TimetableStatus.CANCELLED,
    });
    expect(cancelledSlot.status).toBe(TimetableStatus.CANCELLED);
    expect(cancelledSlot.room).toBeNull();

    // 6. NotificationsService.upsertSetting preserves booleans when null is sent
    const existingPref: any = {
      id: 'pref-1',
      userId: 'teacher-1',
      pushEnabled: false,
      emailEnabled: true,
      dailyDigest: true,
      quietStart: null,
      quietEnd: null,
    };
    const notifSvc = new NotificationsService(
      { get: () => '' } as any,
      {} as any,
      { findOne: async () => existingPref, save: async (x: any) => x } as any,
      {} as any,
    );
    const savedPref = await notifSvc.upsertSetting('teacher-1', {
      pushEnabled: null as any,
      emailEnabled: null as any,
      dailyDigest: null as any,
      quietStart: '22:00',
      quietEnd: '07:00',
    });
    expect(savedPref.pushEnabled).toBe(false);
    expect(savedPref.dailyDigest).toBe(true);
    expect(savedPref.quietStart).toBe('22:00');
  });
});
