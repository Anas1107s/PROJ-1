import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RubricsService, CreateRubricDto } from './rubrics.service';

@ApiTags('Rubrics')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, CourseAccessGuard, PermissionsGuard)
@Controller('classes/:courseId/rubrics')
export class RubricsController {
  constructor(private readonly service: RubricsService) {}

  @RequirePermissions('assignments.view')
  @Get()
  list(@Param('courseId') courseId: string) {
    return this.service.listByCourse(courseId);
  }

  @RequirePermissions('rubrics.manage')
  @Post()
  create(
    @Param('courseId') courseId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateRubricDto,
  ) {
    return this.service.create(courseId, user, dto);
  }
}
