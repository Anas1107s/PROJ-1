import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { InstitutionsModule } from './modules/institutions/institutions.module';
import { ClassesModule } from './modules/classes/classes.module';
import { EnrollmentsModule } from './modules/enrollments/enrollments.module';
import { StreamModule } from './modules/stream/stream.module';
import { ClassworkModule } from './modules/classwork/classwork.module';
import { AssignmentsModule } from './modules/assignments/assignments.module';
import { SubmissionsModule } from './modules/submissions/submissions.module';
import { GradingModule } from './modules/grading/grading.module';
import { RubricsModule } from './modules/rubrics/rubrics.module';
import { ExamsModule } from './modules/exams/exams.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AdminModule } from './modules/admin/admin.module';
import { FilesModule } from './modules/files/files.module';
import { SearchModule } from './modules/search/search.module';
import { GuardianModule } from './modules/guardian/guardian.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { TimetableModule } from './modules/timetable/timetable.module';
import { AuditModule } from './modules/audit/audit.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { FirebaseModule } from './common/firebase/firebase.module';
import { getDatabaseConfig } from './config/database.config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { SecurityModule } from './security/security.module';
import { SecureEnvelopeMiddleware } from './security/secure-envelope.middleware';
import { InputSanitizationMiddleware } from './security/input-sanitization.middleware';
import { RedisThrottlerStorage } from './common/redis/redis-throttler.storage';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      expandVariables: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: getDatabaseConfig,
      inject: [ConfigService],
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: Number(config.get<number>('API_RATE_LIMIT_TTL', 60000)),
            limit: Number(config.get<number>('API_RATE_LIMIT_MAX', 200)),
          },
        ],
        storage: new RedisThrottlerStorage(config),
      }),
    }),
    ScheduleModule.forRoot(),
    AuditModule,
    RbacModule,
    SuperAdminModule,
    FirebaseModule,
    SecurityModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    InstitutionsModule,
    ClassesModule,
    EnrollmentsModule,
    StreamModule,
    ClassworkModule,
    AssignmentsModule,
    SubmissionsModule,
    GradingModule,
    RubricsModule,
    ExamsModule,
    AttendanceModule,
    AnalyticsModule,
    AdminModule,
    FilesModule,
    SearchModule,
    GuardianModule,
    IntegrationsModule,
    TimetableModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(SecureEnvelopeMiddleware, InputSanitizationMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
