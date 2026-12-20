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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Request, Response } from 'express';
import { diskStorage } from 'multer';
import { RequestActor } from '../../common/types/request.types';
import { importUploadDir } from '../../config/storage.config';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateEmployeeDto, QueryEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { EmployeeImportService } from './employee-import.service';
import { EmployeeService } from './employee.service';

/** 上传文件落到私有目录，文件名随机化，避免原始文件名带来的路径与覆盖问题 */
const importStorage = diskStorage({
  destination: (_req, _file, cb) => cb(null, importUploadDir()),
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
});

@Controller('admin/employees')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class EmployeeController {
  constructor(
    private readonly employees: EmployeeService,
    private readonly imports: EmployeeImportService,
  ) {}

  @Get()
  list(@Query() query: QueryEmployeeDto) {
    return this.employees.list(query);
  }

  /** 导入模板下载：直接返回二进制流，不参与统一 JSON 包装 */
  @Get('import/template')
  downloadTemplate(@Res() res: Response): void {
    const buffer = this.imports.buildTemplate();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="employee-import-template.xlsx"');
    res.send(buffer);
  }

  /** 预校验：返回逐行错误，不写员工数据 */
  @Post('import/preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { storage: importStorage, limits: { fileSize: 20 * 1024 * 1024, files: 1 } }))
  previewImport(@UploadedFile() file: Express.Multer.File, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.imports.preview(file, actor.id, req.requestId ?? null);
  }

  @Post('import/:taskId/confirm')
  @HttpCode(HttpStatus.OK)
  confirmImport(@Param('taskId') taskId: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.imports.confirm(taskId, actor.id, req.requestId ?? null);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.employees.detail(id);
  }

  @Post()
  create(@Body() dto: CreateEmployeeDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.employees.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.employees.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.employees.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }
}
