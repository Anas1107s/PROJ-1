import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IsBoolean, IsDateString, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Institution } from '../../database/entities/institution.entity';
import { Department } from '../../database/entities/department.entity';
import { AcademicTerm } from '../../database/entities/academic-term.entity';
import { AuditService } from '../audit/audit.service';

export class UpdateInstitutionDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(255) name?: string;
  @IsOptional() @IsString() @MaxLength(255) domain?: string;
  @IsOptional() @IsObject() settings?: Record<string, any>;
}

export class CreateDepartmentDto {
  @IsString() @MinLength(2) @MaxLength(255) name: string;
  @IsOptional() @IsString() @MaxLength(50) code?: string;
}

export class CreateAcademicTermDto {
  @IsString() @MinLength(2) @MaxLength(100) name: string;
  @IsDateString() startDate: string;
  @IsDateString() endDate: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateHolidayDto {
  @IsString() @MinLength(2) @MaxLength(150) title: string;
  @IsDateString() date: string;
}

@Injectable()
export class InstitutionsService {
  constructor(
    @InjectRepository(Institution) private readonly instRepo: Repository<Institution>,
    @InjectRepository(Department) private readonly deptRepo: Repository<Department>,
    @InjectRepository(AcademicTerm) private readonly termRepo: Repository<AcademicTerm>,
    private readonly auditService: AuditService,
  ) {}

  async getCurrent(institutionId: string) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');
    return inst;
  }

  async updateCurrent(institutionId: string, actorId: string, dto: UpdateInstitutionDto) {
    const inst = await this.getCurrent(institutionId);
    if (dto.name !== undefined) inst.name = dto.name;
    if (dto.domain !== undefined) inst.domain = dto.domain;
    if (dto.settings !== undefined) inst.settings = { ...inst.settings, ...dto.settings };
    const saved = await this.instRepo.save(inst);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'INSTITUTION_UPDATED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: dto,
    });
    return saved;
  }

  async listDepartments(institutionId: string) {
    return this.deptRepo.find({ where: { institutionId }, order: { name: 'ASC' } });
  }

  async createDepartment(institutionId: string, actorId: string, dto: CreateDepartmentDto) {
    const dept = this.deptRepo.create({ institutionId, name: dto.name, code: dto.code });
    const saved = await this.deptRepo.save(dept);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'DEPARTMENT_CREATED',
      resourceType: 'department',
      resourceId: saved.id,
      details: { name: dto.name },
    });
    return saved;
  }

  async deleteDepartment(institutionId: string, actorId: string, deptId: string) {
    const dept = await this.deptRepo.findOne({ where: { id: deptId, institutionId } });
    if (!dept) throw new NotFoundException('Department not found');
    await this.deptRepo.remove(dept);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'DEPARTMENT_DELETED',
      resourceType: 'department',
      resourceId: deptId,
    });
    return { deleted: true };
  }

  async listTerms(institutionId: string) {
    return this.termRepo.find({ where: { institutionId }, order: { startDate: 'DESC' } });
  }

  async createTerm(institutionId: string, actorId: string, dto: CreateAcademicTermDto) {
    if (new Date(dto.endDate) <= new Date(dto.startDate)) {
      throw new BadRequestException('End date must be after start date');
    }
    if (dto.isActive) {
      await this.termRepo.update({ institutionId }, { isActive: false });
    }
    const term = this.termRepo.create({
      institutionId,
      name: dto.name,
      startDate: dto.startDate,
      endDate: dto.endDate,
      isActive: dto.isActive ?? false,
    });
    const saved = await this.termRepo.save(term);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'ACADEMIC_TERM_CREATED',
      resourceType: 'academic_term',
      resourceId: saved.id,
      details: { name: dto.name },
    });
    return saved;
  }

  async activateTerm(institutionId: string, actorId: string, termId: string) {
    const term = await this.termRepo.findOne({ where: { id: termId, institutionId } });
    if (!term) throw new NotFoundException('Academic term not found');
    await this.termRepo.update({ institutionId }, { isActive: false });
    term.isActive = true;
    const saved = await this.termRepo.save(term);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'ACADEMIC_TERM_ACTIVATED',
      resourceType: 'academic_term',
      resourceId: termId,
    });
    return saved;
  }

  async listHolidays(institutionId: string) {
    const inst = await this.getCurrent(institutionId);
    return (inst.settings?.holidays as Array<{ id: string; title: string; date: string }>) || [];
  }

  async addHoliday(institutionId: string, actorId: string, dto: CreateHolidayDto) {
    const inst = await this.getCurrent(institutionId);
    const holidays = ((inst.settings?.holidays as any[]) || []).slice();
    const item = {
      id: `hol_${Date.now()}`,
      title: dto.title.trim(),
      date: dto.date,
    };
    holidays.push(item);
    inst.settings = { ...(inst.settings || {}), holidays };
    await this.instRepo.save(inst);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'ACADEMIC_HOLIDAY_ADDED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: item,
    });
    return item;
  }

  async deleteHoliday(institutionId: string, actorId: string, holidayId: string) {
    const inst = await this.getCurrent(institutionId);
    const holidays = ((inst.settings?.holidays as any[]) || []).filter((h) => h.id !== holidayId);
    inst.settings = { ...(inst.settings || {}), holidays };
    await this.instRepo.save(inst);
    await this.auditService.log({
      institutionId,
      actorId,
      eventType: 'ACADEMIC_HOLIDAY_REMOVED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: { holidayId },
    });
    return { deleted: true };
  }
}
