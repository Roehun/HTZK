import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreatePaperDto, CreateRandomPaperDto, QueryPaperDto, UpdatePaperDto, UpdatePaperStatusDto } from './dto/paper.dto';
import { PaperService } from './paper.service';

@Controller('admin/papers')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('EXAM_ADMIN')
export class PaperController {
  constructor(private readonly papers: PaperService) {}

  @Get()
  list(@Query() query: QueryPaperDto) {
    return this.papers.list(query);
  }

  @Post('random/preview')
  @HttpCode(HttpStatus.OK)
  previewRandom(@Body() dto: CreateRandomPaperDto) {
    return this.papers.previewRandom(dto);
  }

  @Post('random')
  createRandom(@Body() dto: CreateRandomPaperDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.papers.createRandom(dto, actor.id, req.requestId ?? null);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.papers.detail(id);
  }

  @Post()
  create(@Body() dto: CreatePaperDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.papers.createManual(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePaperDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.papers.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdatePaperStatusDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.papers.setStatus(id, dto.status, actor.id, req.requestId ?? null);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.papers.remove(id, actor.id, req.requestId ?? null);
  }
}
