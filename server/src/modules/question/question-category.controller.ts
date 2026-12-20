import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdateStatusDto } from '../org/dto/update-status.dto';
import { CreateQuestionCategoryDto, UpdateQuestionCategoryDto } from './dto/question-category.dto';
import { QuestionCategoryService } from './question-category.service';

@Controller('admin/question-categories')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('EXAM_ADMIN')
export class QuestionCategoryController {
  constructor(private readonly categories: QuestionCategoryService) {}

  @Get('tree')
  tree() {
    return this.categories.tree();
  }

  @Post()
  create(@Body() dto: CreateQuestionCategoryDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.categories.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionCategoryDto,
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
