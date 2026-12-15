import {
  Injectable, NotFoundException, ForbiddenException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { IsArray, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

import { Rubric } from '../../database/entities/rubric.entity';
import { RubricCriterion } from '../../database/entities/rubric-criterion.entity';
import { RubricLevel } from '../../database/entities/rubric-level.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';

export class CreateRubricLevelDto {
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsNumber() @Min(0) points: number;
}

export class CreateRubricCriterionDto {
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsNumber() @Min(0) maxPoints: number;
  @IsArray() @ValidateNested({ each: true }) @Type(() => CreateRubricLevelDto)
  levels: CreateRubricLevelDto[];
}

export class CreateRubricDto {
  @IsString() title: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => CreateRubricCriterionDto)
  criteria: CreateRubricCriterionDto[];
}

@Injectable()
export class RubricsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Rubric) private readonly rubricRepo: Repository<Rubric>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
  ) {}

  async listByCourse(courseId: string) {
    return this.rubricRepo.find({
      where: { courseId },
      relations: { criteria: { levels: true } },
      order: { createdAt: 'DESC' },
    });
  }

  async create(courseId: string, user: AuthUser, dto: CreateRubricDto) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);
    if (!isTeacher) throw new ForbiddenException('Only teachers can create rubrics');

    const created = await this.dataSource.transaction(async (manager) => {
      const rubric = manager.create(Rubric, {
        courseId,
        createdBy: user.id,
        title: dto.title.trim(),
      });
      await manager.save(rubric);

      for (let i = 0; i < dto.criteria.length; i++) {
        const cDto = dto.criteria[i];
        const criterion = manager.create(RubricCriterion, {
          rubricId: rubric.id,
          title: cDto.title,
          description: cDto.description ?? null,
          maxPoints: cDto.maxPoints,
          position: i,
        });
        await manager.save(criterion);

        for (let j = 0; j < (cDto.levels?.length ?? 0); j++) {
          const lDto = cDto.levels[j];
          await manager.save(
            manager.create(RubricLevel, {
              criterionId: criterion.id,
              title: lDto.title,
              description: lDto.description ?? null,
              points: lDto.points,
              position: j,
            }),
          );
        }
      }

      return manager.findOne(Rubric, {
        where: { id: rubric.id },
        relations: { criteria: { levels: true } },
      });
    });

    if (created) {
      await this.firestoreDataset?.upsertRubric(user.institutionId, created);
    }
    return created;
  }
}
