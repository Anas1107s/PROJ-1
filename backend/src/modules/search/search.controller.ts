import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { Topic } from '../../database/entities/topic.entity';

@ApiTags('Search')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('search')
export class SearchController {
  constructor(
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Announcement) private readonly annRepo: Repository<Announcement>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Topic) private readonly topicRepo: Repository<Topic>,
  ) {}

  /**
   * Authorization-filtered global search across classes, announcements, assignments, materials, and topics.
   * Never returns resources from classes or institutions the user is not authorized to access.
   */
  @RequirePermissions('classrooms.view')
  @Get()
  async search(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('type') type?: string,
  ) {
    if (!q || q.trim().length < 2) {
      return { classes: [], announcements: [], classwork: [], topics: [] };
    }
    const term = `%${q.trim()}%`;

    const enrollments = await this.enrollmentRepo.find({
      where: { userId: user.id },
      relations: { course: true },
    });
    const authorizedCourseIds = enrollments
      .filter((e) => e.course && e.course.institutionId === user.institutionId && e.course.status === ClassStatus.ACTIVE)
      .map((e) => e.courseId);

    if (authorizedCourseIds.length === 0) {
      return { classes: [], announcements: [], classwork: [], topics: [] };
    }

    const classes =
      !type || type === 'classes'
        ? await this.courseRepo
            .createQueryBuilder('c')
            .where('c.id IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('(c.name ILIKE :term OR c.subject ILIKE :term OR c.description ILIKE :term)', { term })
            .take(20)
            .getMany()
        : [];

    const announcements =
      !type || type === 'announcements'
        ? await this.annRepo
            .createQueryBuilder('an')
            .where('an.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('an.status = :pub', { pub: PostStatus.PUBLISHED })
            .andWhere('an.content ILIKE :term', { term })
            .take(20)
            .getMany()
        : [];

    const classwork =
      !type || type === 'classwork' || type === 'assignments' || type === 'materials'
        ? await this.assignRepo
            .createQueryBuilder('a')
            .where('a.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('a.status = :pub', { pub: AssignmentStatus.PUBLISHED })
            .andWhere('(a.title ILIKE :term OR a.instructions ILIKE :term)', { term })
            .take(25)
            .getMany()
        : [];

    const topics =
      !type || type === 'topics'
        ? await this.topicRepo
            .createQueryBuilder('t')
            .where('t.courseId IN (:...ids)', { ids: authorizedCourseIds })
            .andWhere('t.name ILIKE :term', { term })
            .take(20)
            .getMany()
        : [];

    return { classes, announcements, classwork, topics };
  }
}
