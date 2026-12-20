import { createReadStream } from 'node:fs';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { EmployeeAuthGuard } from '../auth/guards/employee-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminUserService } from './admin-user.service';
import {
  QueryAdminUserDto,
  CreateAdminUserDto,
  ResetPasswordDto,
  UpdateAdminStatusDto,
  UpdateAdminUserDto,
} from './dto/admin-user.dto';
import { ChangePhoneDto, SendPhoneCodeDto } from './dto/employee-profile.dto';
import { QueryExportTaskDto, QueryImportTaskDto, QueryLogDto, UpdateSystemConfigsDto } from './dto/query.dto';
import { EmployeeProfileService } from './employee-profile.service';
import { SystemConfigService } from './system-config.service';
import { SystemQueryService } from './system-query.service';

@Controller('admin/admins')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class AdminUserController {
  constructor(private readonly admins: AdminUserService) {}

  @Get()
  list(@Query() query: QueryAdminUserDto) {
    return this.admins.list(query);
  }

  @Get('roles')
  roles() {
    return this.admins.roleList();
  }

  @Post()
  create(@Body() dto: CreateAdminUserDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.admins.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAdminUserDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.admins.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAdminStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.admins.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.admins.resetPassword(id, dto.password, actor.id, req.requestId ?? null);
  }
}

@Controller('admin/roles')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class AdminRoleController {
  constructor(private readonly admins: AdminUserService) {}

  @Get()
  list() {
    return this.admins.roleList();
  }
}

@Controller('admin/system-configs')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class SystemConfigController {
  constructor(private readonly configs: SystemConfigService) {}

  @Get()
  list() {
    return this.configs.list();
  }

  @Patch()
  update(@Body() dto: UpdateSystemConfigsDto, @CurrentActor() actor: RequestActor) {
    return this.configs.setMany(dto.items, actor.id).then((keys) => ({ updated: keys }));
  }
}

@Controller('admin')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class LogController {
  constructor(private readonly query: SystemQueryService) {}

  @Get('audit-logs')
  auditLogs(@Query() query: QueryLogDto) {
    return this.query.auditLogList(query);
  }

  @Get('login-logs')
  loginLogs(@Query() query: QueryLogDto) {
    return this.query.loginLogList(query);
  }
}

@Controller('admin')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('EXAM_ADMIN')
export class TaskController {
  constructor(private readonly query: SystemQueryService) {}

  @Get('import-tasks')
  importTasks(@Query() query: QueryImportTaskDto) {
    return this.query.importTaskList(query);
  }

  @Get('import-tasks/:id')
  importTask(@Param('id') id: string) {
    return this.query.importTaskDetail(id);
  }

  @Get('export-tasks')
  exportTasks(@Query() query: QueryExportTaskDto) {
    return this.query.exportTaskList(query);
  }

  /** 导出文件下载：任务归属与字段范围在生成时已确定，下载仅校验任务状态 */
  @Get('export-tasks/:id/download')
  async download(@Param('id') id: string, @Res() res: Response): Promise<void> {
    const file = await this.query.resolveExportFile(id);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.fileName)}"`);
    createReadStream(file.path).pipe(res);
  }
}

@Controller('admin/dashboard')
@UseGuards(AdminAuthGuard)
export class DashboardController {
  constructor(private readonly query: SystemQueryService) {}

  @Get()
  overview() {
    return this.query.dashboard();
  }
}

/** 员工个人中心：资料只读、个人统计与手机号自助变更 */
@Controller('employee/me')
@UseGuards(EmployeeAuthGuard)
export class EmployeeProfileController {
  constructor(private readonly profile: EmployeeProfileService) {}

  @Get()
  detail(@CurrentActor() actor: RequestActor) {
    return this.profile.profile(actor.id);
  }

  @Get('stats')
  stats(@CurrentActor() actor: RequestActor) {
    return this.profile.stats(actor.id);
  }

  @Post('phone/send-code')
  @HttpCode(HttpStatus.OK)
  sendCode(@Body() dto: SendPhoneCodeDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.profile.sendPhoneCode(actor.id, dto.phone, req.ip ?? null);
  }

  @Post('phone')
  @HttpCode(HttpStatus.OK)
  changePhone(@Body() dto: ChangePhoneDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.profile.changePhone(actor.id, dto.phone, dto.code, req.ip ?? null);
  }
}
