import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { Request, Response } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor } from '../auth/auth.decorators';
import { EmployeeAuthGuard } from '../auth/guards/employee-auth.guard';
import { EmployeeDocumentService } from './document-employee.service';
import { DocumentReadLogDto, QueryEmployeeDocumentDto } from './dto/document.dto';

/** 员工端公文：列表、搜索、详情、预览凭证与阅读记录（DOC-06 ~ DOC-11） */
@Controller('employee/documents')
@UseGuards(EmployeeAuthGuard)
export class EmployeeDocumentController {
  constructor(private readonly documents: EmployeeDocumentService) {}

  @Get('categories')
  categories(@CurrentActor() actor: RequestActor) {
    return this.documents.categoryList(actor.id);
  }

  @Get()
  list(@Query() query: QueryEmployeeDocumentDto, @CurrentActor() actor: RequestActor) {
    return this.documents.list(actor.id, query);
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.documents.detail(id, actor.id);
  }

  @Post(':id/favorite')
  @HttpCode(HttpStatus.OK)
  addFavorite(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.documents.addFavorite(id, actor.id);
  }

  @Delete(':id/favorite')
  removeFavorite(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.documents.removeFavorite(id, actor.id);
  }

  @Post(':id/preview-ticket')
  @HttpCode(HttpStatus.OK)
  previewTicket(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.documents.previewTicket(id, actor.id, false);
  }

  @Post(':id/download-ticket')
  @HttpCode(HttpStatus.OK)
  downloadTicket(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.documents.previewTicket(id, actor.id, true);
  }

  @Post(':id/read-logs')
  @HttpCode(HttpStatus.OK)
  logRead(
    @Param('id') id: string,
    @Body() dto: DocumentReadLogDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.documents.logRead(id, dto, actor.id, req.ip ?? null);
  }
}

/** 文件流入口：以短时效凭证访问，不使用登录态，便于小程序 web-view 与预览组件直接打开 */
@Controller('files')
export class DocumentFileController {
  constructor(private readonly documents: EmployeeDocumentService) {}

  @Get('documents/:token')
  async stream(@Param('token') token: string, @Res() res: Response): Promise<void> {
    const { file, path } = await this.documents.resolveFileByToken(token);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.fileSize));
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    );
    res.setHeader('Cache-Control', 'private, max-age=60');
    createReadStream(path).pipe(res);
  }
}
