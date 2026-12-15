import {
  Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

import { TimetableSlot, TimetableStatus } from '../../database/entities/timetable-slot.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';

export class CreateTimetableSlotDto {
  @IsInt() @Min(0) @Max(6) dayOfWeek: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) endTime: string;
  @IsOptional() @IsString() room?: string;
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsUUID() teacherId?: string;
  @IsOptional() @IsString() note?: string;
}

export class UpdateTimetableSlotDto {
  @IsOptional() @IsInt() @Min(0) @Max(6) dayOfWeek?: number;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime?: string;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) endTime?: string;
  @IsOptional() @IsString() room?: string;
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsEnum(TimetableStatus) status?: TimetableStatus;
  @IsOptional() @IsString() note?: string;
}

@Injectable()
export class TimetableService {
  constructor(
    @InjectRepository(TimetableSlot) private readonly slotRepo: Repository<TimetableSlot>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    private readonly auditService: AuditService,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
  ) {}

  private async assertTeacher(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) throw new ForbiddenException('Only teachers or admins can modify timetables');
    return course;
  }

  private assertTimeRangeValid(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('End time must be after start time (HH:mm)');
    }
  }

  private async checkConflicts(
    institutionId: string,
    dayOfWeek: number,
    startTime: string,
    endTime: string,
    teacherId: string | null,
    room: string | null,
    excludeSlotId?: string,
  ) {
    const candidates = await this.slotRepo.find({
      where: {
        institutionId,
        dayOfWeek,
      },
      relations: { course: true },
    });

    for (const existing of candidates) {
      if (excludeSlotId && existing.id === excludeSlotId) continue;
      if (existing.status === TimetableStatus.CANCELLED) continue;

      // Interval overlap: existing.start < newEnd && existing.end > newStart
      const overlaps = existing.startTime < endTime && existing.endTime > startTime;
      if (!overlaps) continue;

      if (teacherId && existing.teacherId === teacherId) {
        throw new ConflictException(
          `Teacher schedule conflict with ${existing.course?.name || 'another class'} (${existing.startTime}-${existing.endTime})`,
        );
      }
      if (room && existing.room && existing.room.trim().toLowerCase() === room.trim().toLowerCase()) {
        throw new ConflictException(
          `Classroom "${room}" conflict with ${existing.course?.name || 'another class'} (${existing.startTime}-${existing.endTime})`,
        );
      }
    }
  }

  async listForCourse(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');
    return this.slotRepo.find({
      where: { courseId },
      relations: { teacher: true, course: true },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async listMySchedule(user: AuthUser) {
    const enrollments = await this.enrollmentRepo.find({ where: { userId: user.id } });
    const enrolledCourseIds = enrollments.map((e) => e.courseId);
    if (enrolledCourseIds.length === 0) return [];

    return this.slotRepo.find({
      where: {
        institutionId: user.institutionId,
        courseId: In(enrolledCourseIds),
      },
      relations: { course: true, teacher: true },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async createSlot(courseId: string, user: AuthUser, dto: CreateTimetableSlotDto) {
    const course = await this.assertTeacher(courseId, user);
    this.assertTimeRangeValid(dto.startTime, dto.endTime);

    const effectiveTeacherId = dto.teacherId ?? course.ownerId;
    const effectiveRoom = dto.room?.trim() || course.room || null;
    await this.checkConflicts(
      user.institutionId,
      dto.dayOfWeek,
      dto.startTime,
      dto.endTime,
      effectiveTeacherId,
      effectiveRoom,
    );

    const slot = this.slotRepo.create({
      institutionId: user.institutionId,
      courseId,
      teacherId: effectiveTeacherId,
      dayOfWeek: dto.dayOfWeek,
      startTime: dto.startTime,
      endTime: dto.endTime,
      room: effectiveRoom,
      subject: dto.subject?.trim() || course.subject || course.name,
      status: TimetableStatus.SCHEDULED,
      note: dto.note?.trim() || null,
    });
    const saved = await this.slotRepo.save(slot);
    await this.firestoreDataset?.upsertTimetableSlot(user.institutionId, saved);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'TIMETABLE_SLOT_CREATED',
      resourceType: 'timetable_slot',
      resourceId: saved.id,
      details: { courseId, dayOfWeek: dto.dayOfWeek, startTime: dto.startTime, endTime: dto.endTime },
    });
    return saved;
  }

  async updateSlot(slotId: string, user: AuthUser, dto: UpdateTimetableSlotDto) {
    const slot = await this.slotRepo.findOne({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Timetable slot not found');
    await this.assertTeacher(slot.courseId, user);

    const nextDay = dto.dayOfWeek ?? slot.dayOfWeek;
    const nextStart = dto.startTime ?? slot.startTime;
    const nextEnd = dto.endTime ?? slot.endTime;
    const nextRoom = dto.room !== undefined ? (dto.room?.trim() || null) : slot.room;
    const nextStatus = dto.status ?? slot.status;

    this.assertTimeRangeValid(nextStart, nextEnd);
    if (nextStatus !== TimetableStatus.CANCELLED) {
      await this.checkConflicts(
        slot.institutionId,
        nextDay,
        nextStart,
        nextEnd,
        slot.teacherId,
        nextRoom,
        slot.id,
      );
    }

    slot.dayOfWeek = nextDay;
    slot.startTime = nextStart;
    slot.endTime = nextEnd;
    slot.room = nextRoom;
    if (dto.subject !== undefined) slot.subject = dto.subject?.trim() || null;
    slot.status = nextStatus;
    if (dto.note !== undefined) slot.note = dto.note?.trim() || null;

    const saved = await this.slotRepo.save(slot);
    await this.firestoreDataset?.upsertTimetableSlot(user.institutionId, saved);
    return saved;
  }

  async deleteSlot(slotId: string, user: AuthUser) {
    const slot = await this.slotRepo.findOne({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Timetable slot not found');
    await this.assertTeacher(slot.courseId, user);
    await this.slotRepo.remove(slot);
    return { deleted: true };
  }
}
