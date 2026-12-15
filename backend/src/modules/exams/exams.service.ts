import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsNumber,
  IsOptional, IsString, IsUUID, Min, ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';

import { Question, QuestionType } from '../../database/entities/question.entity';
import { QuestionOption } from '../../database/entities/question-option.entity';
import { Exam, ExamStatus } from '../../database/entities/exam.entity';
import { ExamQuestion } from '../../database/entities/exam-question.entity';
import { ExamAttempt, AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { ExamAnswer } from '../../database/entities/exam-answer.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { NotificationCategory, NotificationPriority } from '../../database/entities/notification.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';

export class QuestionOptionDto {
  @IsString() content: string;
  @IsBoolean() isCorrect: boolean;
}

export class CreateQuestionDto {
  @IsEnum(QuestionType) type: QuestionType;
  @IsString() content: string;
  @IsOptional() @IsString() explanation?: string;
  @IsOptional() @IsNumber() @Min(0) points?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];
}

export class CreateExamDto {
  @IsString() title: string;
  @IsOptional() @IsString() instructions?: string;
  @IsNumber() @Min(1) durationMinutes: number;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsOptional() @IsUUID() topicId?: string;
  @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @IsOptional() @IsBoolean() randomizeOptions?: boolean;
  @IsOptional() @IsBoolean() publishNow?: boolean;
  @IsArray() @IsUUID('4', { each: true }) questionIds: string[];
}

export class AutosaveAnswerDto {
  @IsUUID() questionId: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) selectedOptions?: string[];
  @IsOptional() @IsString() textAnswer?: string;
}

export class ManualGradeAnswerDto {
  @IsNumber() @Min(0) awardedPoints: number;
  @IsOptional() @IsString() feedback?: string;
}

@Injectable()
export class ExamsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Question) private readonly questionRepo: Repository<Question>,
    @InjectRepository(QuestionOption) private readonly optionRepo: Repository<QuestionOption>,
    @InjectRepository(Exam) private readonly examRepo: Repository<Exam>,
    @InjectRepository(ExamQuestion) private readonly examQuestionRepo: Repository<ExamQuestion>,
    @InjectRepository(ExamAttempt) private readonly attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(ExamAnswer) private readonly answerRepo: Repository<ExamAnswer>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  private async assertTeacher(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) throw new ForbiddenException('Only teachers can manage question bank and exams');
    return course;
  }

  private shuffleArray<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Question Bank
  async createQuestion(courseId: string, user: AuthUser, dto: CreateQuestionDto) {
    await this.assertTeacher(courseId, user);
    return this.dataSource.transaction(async (manager) => {
      const q = manager.create(Question, {
        courseId,
        createdBy: user.id,
        type: dto.type,
        content: dto.content,
        explanation: dto.explanation ?? null,
        points: dto.points ?? 1,
        tags: dto.tags ?? [],
      });
      await manager.save(q);

      if (dto.options?.length) {
        for (let i = 0; i < dto.options.length; i++) {
          await manager.save(
            manager.create(QuestionOption, {
              questionId: q.id,
              content: dto.options[i].content,
              isCorrect: dto.options[i].isCorrect,
              position: i,
            }),
          );
        }
      }
      return manager.findOne(Question, { where: { id: q.id }, relations: { options: true } });
    });
  }

  async listQuestionBank(courseId: string, user: AuthUser, search?: string) {
    await this.assertTeacher(courseId, user);
    const qb = this.questionRepo
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.options', 'options')
      .where('q.courseId = :courseId', { courseId })
      .orderBy('q.createdAt', 'DESC');
    if (search) {
      qb.andWhere('q.content ILIKE :s', { s: `%${search}%` });
    }
    return qb.getMany();
  }

  // Exams
  async createExam(courseId: string, user: AuthUser, dto: CreateExamDto) {
    const course = await this.assertTeacher(courseId, user);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException('Exam end time must be after start time');
    }

    const status = dto.publishNow
      ? (startsAt <= new Date() ? ExamStatus.ACTIVE : ExamStatus.SCHEDULED)
      : ExamStatus.DRAFT;

    const saved = await this.dataSource.transaction(async (manager) => {
      const exam = manager.create(Exam, {
        courseId,
        topicId: dto.topicId ?? null,
        createdBy: user.id,
        title: dto.title.trim(),
        instructions: dto.instructions ?? null,
        durationMinutes: dto.durationMinutes,
        startsAt,
        endsAt,
        status,
        randomizeQuestions: dto.randomizeQuestions ?? false,
        randomizeOptions: dto.randomizeOptions ?? false,
      });
      await manager.save(exam);

      for (let i = 0; i < dto.questionIds.length; i++) {
        await manager.save(
          manager.create(ExamQuestion, {
            examId: exam.id,
            questionId: dto.questionIds[i],
            position: i,
          }),
        );
      }
      return exam;
    });

    if (status !== ExamStatus.DRAFT) {
      const students = await this.enrollmentRepo.find({
        where: { courseId, role: EnrollmentRole.STUDENT },
      });
      for (const st of students) {
        await this.notificationsService.dispatch({
          userId: st.userId,
          courseId,
          category: NotificationCategory.EXAMINATION,
          priority: NotificationPriority.HIGH,
          title: `${course.name}: Exam Scheduled`,
          body: `${saved.title} (${saved.durationMinutes} min)`,
          referenceType: 'exam',
          referenceId: saved.id,
          idempotencyKey: `exam:${saved.id}:user:${st.userId}`,
        });

        if (typeof this.guardianRepo?.find === 'function') {
          const parentLinks = await this.guardianRepo.find({
            where: {
              studentId: st.userId,
              institutionId: course.institutionId,
              status: GuardianStatus.APPROVED,
            },
          });
          for (const link of parentLinks) {
            await this.notificationsService.dispatch({
              userId: link.guardianId,
              courseId,
              category: NotificationCategory.EXAMINATION,
              priority: NotificationPriority.HIGH,
              title: `${course.name}: Upcoming Examination (${saved.title})`,
              body: `Scheduled for your linked student (${saved.durationMinutes} min).`,
              referenceType: 'exam',
              referenceId: saved.id,
              idempotencyKey: `exam-parent:${saved.id}:guardian:${link.guardianId}:stu:${st.userId}`,
            });
          }
        }
      }
    }

    await this.firestoreDataset?.upsertExam(user.institutionId, saved);

    return saved;
  }

  async listExams(courseId: string, user: AuthUser) {
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    const qb = this.examRepo
      .createQueryBuilder('e')
      .where('e.courseId = :courseId', { courseId })
      .orderBy('e.startsAt', 'DESC');

    if (!isTeacher) {
      qb.andWhere('e.status != :draft', { draft: ExamStatus.DRAFT });
    }
    return qb.getMany();
  }

  /**
   * Student starts an exam attempt.
   * Server clock enforces exam start/end window! Device clock is never trusted.
   */
  async startAttempt(examId: string, user: AuthUser) {
    const exam = await this.examRepo.findOne({
      where: { id: examId },
      relations: { course: true, examQuestions: { question: { options: true } } },
    });
    if (!exam) throw new NotFoundException('Exam not found');
    if (exam.course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId: exam.courseId, userId: user.id },
    });
    if (!enrollment) throw new ForbiddenException('Not enrolled in this class');

    const serverNow = new Date();
    if (exam.status === ExamStatus.DRAFT) {
      throw new ForbiddenException('Exam is not published');
    }
    if (serverNow < exam.startsAt) {
      throw new ForbiddenException('Exam has not started yet (server clock)');
    }
    if (serverNow > exam.endsAt) {
      throw new ForbiddenException('Exam window has closed (server clock)');
    }

    let attempt = await this.attemptRepo.findOne({
      where: { examId, studentId: user.id },
      relations: { answers: true },
    });

    if (!attempt) {
      let orderedIds = exam.examQuestions
        .sort((a, b) => a.position - b.position)
        .map((eq) => eq.questionId);
      if (exam.randomizeQuestions) {
        orderedIds = this.shuffleArray(orderedIds);
      }

      attempt = this.attemptRepo.create({
        examId,
        studentId: user.id,
        status: AttemptStatus.IN_PROGRESS,
        questionOrder: orderedIds,
      });
      await this.attemptRepo.save(attempt);
      attempt.answers = [];

      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        eventType: 'EXAM_STARTED',
        resourceType: 'exam_attempt',
        resourceId: attempt.id,
        details: { examId, questionCount: orderedIds.length },
      });
    }

    const effectiveDeadline = new Date(
      Math.min(
        attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000,
        exam.endsAt.getTime(),
      ),
    );
    const remainingSeconds = Math.max(0, Math.floor((effectiveDeadline.getTime() - serverNow.getTime()) / 1000));

    // Strip isCorrect flags from options before returning to student!
    const questionMap = new Map(exam.examQuestions.map((eq) => [eq.questionId, eq.question]));
    const questions = attempt.questionOrder
      .map((qid) => questionMap.get(qid))
      .filter(Boolean)
      .map((q) => {
        let opts = (q!.options || []).map((o) => ({ id: o.id, content: o.content }));
        if (exam.randomizeOptions) {
          opts = this.shuffleArray(opts);
        }
        return {
          id: q!.id,
          type: q!.type,
          content: q!.content,
          points: Number(q!.points),
          options: opts,
        };
      });

    return {
      attemptId: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      serverNow,
      effectiveDeadline,
      remainingSeconds,
      questions,
      savedAnswers: attempt.answers,
    };
  }

  /**
   * Idempotent answer autosave with server-side question & option validation (UPSERT on (attemptId, questionId)).
   */
  async autosaveAnswer(attemptId: string, user: AuthUser, dto: AutosaveAnswerDto) {
    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
      relations: { exam: { examQuestions: { question: { options: true } } } },
    });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (attempt.studentId !== user.id) {
      throw new ForbiddenException('Access denied: not your exam attempt');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Exam attempt is already submitted');
    }

    const eq = (attempt.exam?.examQuestions || []).find((q) => q.questionId === dto.questionId);
    if (!eq) {
      throw new BadRequestException('Question does not belong to this exam');
    }

    if (dto.selectedOptions?.length) {
      const validOptionIds = new Set((eq.question?.options || []).map((o) => o.id));
      const allValid = dto.selectedOptions.every((optId) => validOptionIds.has(optId));
      if (!allValid) {
        throw new BadRequestException('Submitted option does not belong to this question');
      }
    }

    const serverNow = new Date();
    const graceMs = 15000; // 15s network latency tolerance on autosave
    const deadlineMs = Math.min(
      attempt.startedAt.getTime() + attempt.exam.durationMinutes * 60 * 1000,
      attempt.exam.endsAt.getTime(),
    );
    if (serverNow.getTime() > deadlineMs + graceMs) {
      throw new ForbiddenException('Exam duration has expired (server time)');
    }

    let answer = await this.answerRepo.findOne({
      where: { attemptId, questionId: dto.questionId },
    });
    if (!answer) {
      answer = this.answerRepo.create({
        attemptId,
        questionId: dto.questionId,
      });
    }
    if (dto.selectedOptions !== undefined) answer.selectedOptions = dto.selectedOptions;
    if (dto.textAnswer !== undefined) answer.textAnswer = dto.textAnswer;

    return this.answerRepo.save(answer);
  }

  /**
   * Submit exam attempt & run objective auto-marking (MCQ, MULTI_SELECT, TRUE_FALSE).
   */
  async submitAttempt(attemptId: string, user: AuthUser) {
    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
      relations: { exam: { examQuestions: { question: { options: true } } }, answers: true },
    });
    if (!attempt) throw new NotFoundException('Exam attempt not found');
    if (attempt.studentId !== user.id) {
      throw new ForbiddenException('Access denied');
    }
    if (attempt.status !== AttemptStatus.IN_PROGRESS) {
      return attempt; // Idempotent return if already submitted
    }

    const serverNow = new Date();
    const deadlineMs = Math.min(
      attempt.startedAt.getTime() + attempt.exam.durationMinutes * 60 * 1000,
      attempt.exam.endsAt.getTime(),
    );
    const isTimedOut = serverNow.getTime() > deadlineMs + 30000;
    if (serverNow.getTime() > attempt.exam.endsAt.getTime() + 60000) {
      throw new ForbiddenException('Exam submission rejected: window closed (server clock)');
    }

    let autoScore = 0;
    let hasSubjective = false;

    const qMap = new Map(attempt.exam.examQuestions.map((eq) => [eq.questionId, eq.question]));
    for (const ans of attempt.answers) {
      const q = qMap.get(ans.questionId);
      if (!q) continue;

      if (
        q.type === QuestionType.MCQ ||
        q.type === QuestionType.TRUE_FALSE ||
        q.type === QuestionType.MULTI_SELECT
      ) {
        const correctIds = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
        const selectedIds = new Set(ans.selectedOptions || []);
        const exactMatch =
          correctIds.size === selectedIds.size &&
          Array.from(correctIds).every((id) => selectedIds.has(id));
        ans.isCorrect = exactMatch;
        ans.awardedPoints = exactMatch ? Number(q.points) : 0;
        autoScore += ans.awardedPoints;
        await this.answerRepo.save(ans);
      } else {
        hasSubjective = true;
      }
    }

    attempt.status = isTimedOut
      ? AttemptStatus.TIMED_OUT
      : hasSubjective
        ? AttemptStatus.SUBMITTED
        : AttemptStatus.GRADED;
    attempt.submittedAt = serverNow;
    attempt.autoScore = autoScore;
    if (!hasSubjective) {
      attempt.finalScore = autoScore;
    }

    await this.attemptRepo.save(attempt);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'EXAM_SUBMITTED',
      resourceType: 'exam_attempt',
      resourceId: attempt.id,
      details: { examId: attempt.examId, autoScore },
    });

    return attempt;
  }

  async manualGradeAnswer(
    attemptId: string,
    questionId: string,
    user: AuthUser,
    dto: ManualGradeAnswerDto,
  ) {
    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
      relations: { exam: true, answers: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    await this.assertTeacher(attempt.exam.courseId, user);

    let answer = await this.answerRepo.findOne({ where: { attemptId, questionId } });
    if (!answer) {
      answer = this.answerRepo.create({ attemptId, questionId });
    }
    answer.awardedPoints = dto.awardedPoints;
    answer.graderFeedback = dto.feedback ?? null;
    await this.answerRepo.save(answer);

    const allAnswers = await this.answerRepo.find({ where: { attemptId } });
    const total = allAnswers.reduce((acc, a) => acc + Number(a.awardedPoints ?? 0), 0);
    attempt.finalScore = total;
    attempt.status = AttemptStatus.GRADED;
    await this.attemptRepo.save(attempt);

    return { attemptId, finalScore: total, answer };
  }

  async releaseResults(examId: string, user: AuthUser) {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Exam not found');
    await this.assertTeacher(exam.courseId, user);

    exam.status = ExamStatus.RESULTS_RELEASED;
    await this.examRepo.save(exam);

    const attempts = await this.attemptRepo.find({ where: { examId } });
    for (const att of attempts) {
      att.status = AttemptStatus.RETURNED;
      await this.attemptRepo.save(att);
      await this.notificationsService.dispatch({
        userId: att.studentId,
        courseId: exam.courseId,
        category: NotificationCategory.GRADE_PUBLISHED,
        title: `Exam Results: ${exam.title}`,
        body: `Your score: ${att.finalScore ?? att.autoScore ?? 0}`,
        referenceType: 'exam_attempt',
        referenceId: att.id,
        idempotencyKey: `exam-release:${exam.id}:user:${att.studentId}`,
      });

      if (typeof this.guardianRepo?.find === 'function') {
        const parentLinks = await this.guardianRepo.find({
          where: {
            studentId: att.studentId,
            institutionId: user.institutionId,
            status: GuardianStatus.APPROVED,
          },
        });
        for (const link of parentLinks) {
          await this.notificationsService.dispatch({
            userId: link.guardianId,
            courseId: exam.courseId,
            category: NotificationCategory.GRADE_PUBLISHED,
            title: `Published Exam Results: ${exam.title}`,
            body: `Score for your linked student: ${att.finalScore ?? att.autoScore ?? 0}`,
            referenceType: 'exam_attempt',
            referenceId: att.id,
            idempotencyKey: `exam-release-parent:${exam.id}:guardian:${link.guardianId}:stu:${att.studentId}`,
          });
        }
      }
    }
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'EXAM_RESULTS_RELEASED',
      resourceType: 'exam',
      resourceId: exam.id,
      details: { releasedAttempts: attempts.length },
    });

    return { released: true, count: attempts.length };
  }

  async getAttemptResult(attemptId: string, user: AuthUser) {
    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
      relations: { exam: true, answers: { question: { options: true } } },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    if (attempt.studentId !== user.id) {
      await this.assertTeacher(attempt.exam.courseId, user);
    } else if (
      attempt.exam.status !== ExamStatus.RESULTS_RELEASED &&
      attempt.status !== AttemptStatus.RETURNED
    ) {
      return {
        attemptId: attempt.id,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
        message: 'Results will be available after the teacher releases them.',
      };
    }

    return attempt;
  }

  async getQuestionAnalysis(examId: string, user: AuthUser) {
    const exam = await this.examRepo.findOne({
      where: { id: examId },
      relations: { examQuestions: { question: true } },
    });
    if (!exam) throw new NotFoundException('Exam not found');
    await this.assertTeacher(exam.courseId, user);

    const attempts = await this.attemptRepo.find({
      where: { examId },
      relations: { answers: true },
    });

    return exam.examQuestions.map((eq) => {
      const qAnswers = attempts.flatMap((a) => a.answers.filter((ans) => ans.questionId === eq.questionId));
      const total = qAnswers.length;
      const correctCount = qAnswers.filter((a) => a.isCorrect === true).length;
      const avgPoints =
        total > 0
          ? Math.round((qAnswers.reduce((s, a) => s + Number(a.awardedPoints ?? 0), 0) / total) * 100) / 100
          : 0;
      return {
        questionId: eq.questionId,
        content: eq.question?.content,
        type: eq.question?.type,
        maxPoints: Number(eq.question?.points ?? 0),
        responsesCount: total,
        correctCount,
        accuracyPercent: total > 0 ? Math.round((correctCount / total) * 10000) / 100 : 0,
        averagePoints: avgPoints,
      };
    });
  }
}
