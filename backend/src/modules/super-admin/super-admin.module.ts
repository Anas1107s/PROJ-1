import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Institution } from '../../database/entities/institution.entity';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Session } from '../../database/entities/session.entity';
import { MfaCredential } from '../../database/entities/mfa-credential.entity';
import { FileObject } from '../../database/entities/file-object.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { SuperAdminService } from './super-admin.service';
import { SuperAdminController } from './super-admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Institution,
      PlatformSetting,
      User,
      UserRole,
      Course,
      Session,
      MfaCredential,
      FileObject,
      AuditEvent,
    ]),
  ],
  controllers: [SuperAdminController],
  providers: [SuperAdminService],
  exports: [SuperAdminService],
})
export class SuperAdminModule {}
