import {
  Body,
  Controller,
  Delete,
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
import { UpdateStatusDto } from '../org/dto/update-status.dto';
import { CreateQuestionDto, QueryQuestionDto, UpdateQuestionDto } from './dto/question.dto';
import { QuestionImportService } from './question-import.service';
import { QuestionService } from './question.service';

const importStorage = diskStorage({
  destination: (_req, _file, cb) => cb(null, importUploadDir()),
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
});

@Controller('admin/questions')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('EXAM_ADMIN')
export class QuestionController {
  constructor(
    private readonly questions: QuestionService,
    private readonly imports: QuestionImportService,
  ) {}

  @Get()
  list(@Query() query: QueryQuestionDto) {
    return this.questions.list(query);
  }

  /** 导入模板与预校验必须声明在 :id 路由之前，否则会被参数路由拦截 */
  @Get('import/template')
  downloadTemplate(@Res() res: Response): void {
    const buffer = this.imports.buildTemplate();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="question-import-template.xlsx"');
    res.send(buffer);
  }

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
    return this.questions.detail(id);
  }

  @Post()
  create(@Body() dto: CreateQuestionDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.questions.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateQuestionDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.questions.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.questions.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.questions.remove(id, actor.id, req.requestId ?? null);
  }
}
