import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { resolveJwtAccessSecret } from '../../common/config/security-config.util';
import { Announcement } from '../../database/entities/announcement.entity';
import { AnnouncementAttachment } from '../../database/entities/announcement-attachment.entity';
import { Comment } from '../../database/entities/comment.entity';
import { Course } from '../../database/entities/course.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Session } from '../../database/entities/session.entity';
import { StreamController } from './stream.controller';
import { StreamService } from './stream.service';
import { StreamGateway } from './stream.gateway';

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtAccessSecret(config),
      }),
    }),
    TypeOrmModule.forFeature([
      Announcement,
      AnnouncementAttachment,
      Comment,
      Course,
      Institution,
      Enrollment,
      Assignment,
      Session,
    ]),
  ],
  controllers: [StreamController],
  providers: [StreamService, StreamGateway],
  exports: [StreamService, StreamGateway],
})
export class StreamModule {}
