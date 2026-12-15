import {
  Injectable, CanActivate, ExecutionContext,
  ForbiddenException, NotFoundException, SetMetadata
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../decorators/current-user.decorator';

export const COURSE_ROLES_KEY = 'courseRoles';
export const RequireCourseRoles = (...roles: EnrollmentRole[]) =>
  SetMetadata(COURSE_ROLES_KEY, roles);

/**
 * Enforces institution isolation + course membership + enrollment role checks.
 */
@Injectable()
export class CourseAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(Course)
    private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepo: Repository<Enrollment>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    const courseId = request.params.courseId || request.params.id;
    if (!courseId) {
      return true;
    }

    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) {
      throw new NotFoundException('Class not found');
    }

    // Platform Super Admin has global read/governance visibility across institutions
    if (user.roles.includes(RoleName.PLATFORM_SUPER_ADMIN)) {
      request.course = course;
      return true;
    }

    // Strict tenant isolation: never allow cross-institution access
    if (course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Access denied: cross-institution access is forbidden');
    }

    // Institution Admin can inspect courses within their own institution
    if (user.roles.includes(RoleName.ADMIN)) {
      request.course = course;
      return true;
    }

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: user.id },
    });

    if (!enrollment) {
      throw new ForbiddenException('Access denied: you are not a member of this class');
    }

    const allowedCourseRoles = this.reflector.getAllAndOverride<EnrollmentRole[]>(
      COURSE_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (allowedCourseRoles && allowedCourseRoles.length > 0) {
      if (!allowedCourseRoles.includes(enrollment.role)) {
        throw new ForbiddenException('Access denied: insufficient class role');
      }
    }

    request.course = course;
    request.enrollment = enrollment;
    return true;
  }
}
