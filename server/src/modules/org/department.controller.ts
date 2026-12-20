import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DepartmentService } from './department.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { UpdateStatusDto } from './dto/update-status.dto';

/** 部门管理仅系统管理员可操作（PRD 角色权限） */
@Controller('admin/departments')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class DepartmentController {
  constructor(private readonly departments: DepartmentService) {}

  @Get('tree')
  tree() {
    return this.departments.tree();
  }

  @Post()
  create(@Body() dto: CreateDepartmentDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.departments.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.departments.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.departments.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }
}
