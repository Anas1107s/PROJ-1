import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Course } from '../../database/entities/course.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Topic } from '../../database/entities/topic.entity';
import { SearchController } from './search.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Enrollment, Course, Announcement, Assignment, Topic])],
  controllers: [SearchController],
})
export class SearchModule {}
