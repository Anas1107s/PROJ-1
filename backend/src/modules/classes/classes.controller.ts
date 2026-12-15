import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CourseAccessGuard } from '../../common/guards/course-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  RequirePermissions,
  RequireAnyPermission,
} from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { ClassStatus } from '../../database/entities/course.entity';
import { ClassesService } from './classes.service';
import { CreateClassDto, JoinClassByCodeDto, UpdateClassDto } from './dto/classes.dto';

export class ReportAbuseDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

@ApiTags('Classes')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @RequirePermissions('classrooms.create')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateClassDto) {
    return this.classesService.createClass(user, dto);
  }

  @RequirePermissions('classrooms.view')
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('status') status?: ClassStatus) {
    return this.classesService.listMyClasses(user, status);
  }

  @RequirePermissions('classrooms.join')
  @Post('join')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  joinByCode(@CurrentUser() user: AuthUser, @Body() dto: JoinClassByCodeDto) {
    return this.classesService.joinByCode(user, dto.classCode);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.view')
  @Post(':id/report-abuse')
  reportAbuse(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: ReportAbuseDto,
  ) {
    return this.classesService.reportAbuse(id, user, body?.reason || '');
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.view')
  @Get(':id')
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classesService.getClassDetail(id, user);
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.edit')
  @Patch(':id')
  update(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body() dto: UpdateClassDto) {
    return this.classesService.updateClass(id, user, dto);
  }

  @UseGuards(CourseAccessGuard)
  @RequireAnyPermission('classrooms.archive', 'classrooms.delete')
  @Delete(':id')
  archiveOrDelete(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Query('permanent') permanent?: string,
  ) {
    return this.classesService.deleteOrArchiveClass(id, user, permanent !== 'true');
  }

  @UseGuards(CourseAccessGuard)
  @RequirePermissions('classrooms.code.manage')
  @Post(':id/code/reset')
  resetCode(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classesService.resetClassCode(id, user);
  }
}
