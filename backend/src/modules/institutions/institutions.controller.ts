import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RoleName } from '../../database/entities/user-role.entity';
import {
  InstitutionsService,
  UpdateInstitutionDto,
  CreateDepartmentDto,
  CreateAcademicTermDto,
  CreateHolidayDto,
} from './institutions.service';

@ApiTags('Institutions')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly service: InstitutionsService) {}

  @RequirePermissions('institutions.view')
  @Get('current')
  getCurrent(@CurrentUser() user: AuthUser) {
    return this.service.getCurrent(user.institutionId);
  }

  @Patch('current')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('institutions.edit')
  updateCurrent(@CurrentUser() user: AuthUser, @Body() dto: UpdateInstitutionDto) {
    return this.service.updateCurrent(user.institutionId, user.id, dto);
  }

  @RequirePermissions('academics.view')
  @Get('departments')
  listDepartments(@CurrentUser() user: AuthUser) {
    return this.service.listDepartments(user.institutionId);
  }

  @Post('departments')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.departments.manage')
  createDepartment(@CurrentUser() user: AuthUser, @Body() dto: CreateDepartmentDto) {
    return this.service.createDepartment(user.institutionId, user.id, dto);
  }

  @Delete('departments/:id')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.departments.manage')
  deleteDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteDepartment(user.institutionId, user.id, id);
  }

  @RequirePermissions('academics.view')
  @Get('academic-terms')
  listTerms(@CurrentUser() user: AuthUser) {
    return this.service.listTerms(user.institutionId);
  }

  @Post('academic-terms')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.terms.manage')
  createTerm(@CurrentUser() user: AuthUser, @Body() dto: CreateAcademicTermDto) {
    return this.service.createTerm(user.institutionId, user.id, dto);
  }

  @Patch('academic-terms/:id/activate')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.terms.manage')
  activateTerm(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.activateTerm(user.institutionId, user.id, id);
  }

  @RequirePermissions('academics.view')
  @Get('holidays')
  listHolidays(@CurrentUser() user: AuthUser) {
    return this.service.listHolidays(user.institutionId);
  }

  @Post('holidays')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.terms.manage')
  addHoliday(@CurrentUser() user: AuthUser, @Body() dto: CreateHolidayDto) {
    return this.service.addHoliday(user.institutionId, user.id, dto);
  }

  @Delete('holidays/:id')
  @Roles(RoleName.ADMIN)
  @RequirePermissions('academics.terms.manage')
  deleteHoliday(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteHoliday(user.institutionId, user.id, id);
  }
}
