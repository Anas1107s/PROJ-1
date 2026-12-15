import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Rubric } from '../../database/entities/rubric.entity';
import { RubricCriterion } from '../../database/entities/rubric-criterion.entity';
import { RubricLevel } from '../../database/entities/rubric-level.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { RubricsController } from './rubrics.controller';
import { RubricsService } from './rubrics.service';

@Module({
  imports: [TypeOrmModule.forFeature([Rubric, RubricCriterion, RubricLevel, Course, Enrollment])],
  controllers: [RubricsController],
  providers: [RubricsService],
  exports: [RubricsService],
})
export class RubricsModule {}
