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
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Request } from 'express';
import { diskStorage } from 'multer';
import { RequestActor } from '../../common/types/request.types';
import { documentUploadDir } from '../../config/storage.config';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdateStatusDto } from '../org/dto/update-status.dto';
import { DocumentCategoryService } from './document-category.service';
import { DocumentService } from './document.service';
import {
  CreateDocumentCategoryDto,
  CreateDocumentDto,
  PublishDocumentDto,
  QueryDocumentDto,
  QueryReadLogDto,
  SetDocumentGrantsDto,
  UpdateDocumentCategoryDto,
  UpdateDocumentDto,
} from './dto/document.dto';

/** 上传文件落到私有目录，文件名随机化，避免原始文件名带来的覆盖与路径问题 */
const documentStorage = diskStorage({
  destination: (_req, _file, cb) => cb(null, documentUploadDir()),
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
});

@Controller('admin/document-categories')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('DOC_ADMIN')
export class DocumentCategoryController {
  constructor(private readonly categories: DocumentCategoryService) {}

  @Get()
  list() {
    return this.categories.list();
  }

  @Post()
  create(@Body() dto: CreateDocumentCategoryDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.categories.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentCategoryDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.categories.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.categories.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.categories.remove(id, actor.id, req.requestId ?? null);
  }
}

@Controller('admin/documents')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('DOC_ADMIN')
export class DocumentController {
  constructor(private readonly documents: DocumentService) {}

  @Get()
  list(@Query() query: QueryDocumentDto) {
    return this.documents.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.documents.detail(id);
  }

  @Post()
  create(@Body() dto: CreateDocumentDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.documents.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDocumentDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.documents.update(id, dto, actor.id, req.requestId ?? null);
  }

  /** 上传或替换公文文件，替换已发布文件会记录高风险操作日志 */
  @Post(':id/files')
  @UseInterceptors(FileInterceptor('file', { storage: documentStorage, limits: { fileSize: 200 * 1024 * 1024, files: 1 } }))
  uploadFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.documents.uploadFile(id, file, actor.id, req.requestId ?? null);
  }

  @Put(':id/grants')
  setGrants(
    @Param('id') id: string,
    @Body() dto: SetDocumentGrantsDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.documents.setGrants(id, dto, actor.id, req.requestId ?? null);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @Param('id') id: string,
    @Body() dto: PublishDocumentDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.documents.publish(id, dto.publishAt, dto.expireAt, actor.id, req.requestId ?? null);
  }

  @Post(':id/unpublish')
  @HttpCode(HttpStatus.OK)
  unpublish(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.documents.unpublish(id, actor.id, req.requestId ?? null);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.documents.remove(id, actor.id, req.requestId ?? null);
  }

  @Get(':id/read-statistics')
  readStatistics(@Param('id') id: string, @Query() query: QueryReadLogDto) {
    return this.documents.readStatistics(id, query);
  }
}
