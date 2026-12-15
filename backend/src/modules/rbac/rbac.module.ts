import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Permission,
  RbacRole,
  RolePermission,
} from '../../database/entities/rbac.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { User } from '../../database/entities/user.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { Session } from '../../database/entities/session.entity';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { RbacService } from './rbac.service';
import { RbacController } from './rbac.controller';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      RbacRole,
      Permission,
      RolePermission,
      UserRole,
      User,
      Institution,
      Course,
      Enrollment,
      GuardianRelationship,
      Session,
    ]),
  ],
  controllers: [RbacController],
  providers: [RbacService, PermissionsGuard, RolesGuard, CourseAccessGuard],
  exports: [RbacService, PermissionsGuard, RolesGuard, CourseAccessGuard],
})
export class RbacModule {}
