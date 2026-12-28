import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import { SearchService } from './search.service';

@ApiTags('Search')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * Authorization-filtered global search across classes, announcements, assignments, materials, and topics.
   * Never returns resources from classes or institutions the user is not authorized to access.
   */
  @RequirePermissions('classrooms.view')
  @Get()
  search(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('type') type?: string,
  ) {
    return this.searchService.globalSearch(user, q, type);
  }

  /**
   * Low-overhead Teacher search across students, assignments, and marks within ONLY this teacher's classes.
   */
  @RequirePermissions('reports.class.view')
  @Get('teacher')
  teacherSearch(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: number,
  ) {
    return this.searchService.teacherSearch(
      user,
      q,
      type,
      limit ? Number(limit) : undefined,
    );
  }

  /**
   * Low-overhead School Admin search across students, teachers, parents, classrooms, and financial records.
   */
  @Roles(RoleName.ADMIN)
  @RequirePermissions('reports.institution.view')
  @Get('admin')
  adminSearch(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: number,
  ) {
    return this.searchService.adminSearch(
      user,
      q,
      type,
      limit ? Number(limit) : undefined,
    );
  }
}
