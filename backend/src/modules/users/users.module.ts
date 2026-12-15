import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { Session } from '../../database/entities/session.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserRole, Enrollment, Submission, ExamAttempt, Session])],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
