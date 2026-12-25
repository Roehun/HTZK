import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AssignGradingDto, GradeTaskDto, QueryGradingTaskDto } from './dto/grading.dto';
import { GradingService } from './grading.service';

/** 阅卷工作台：阅卷员与考试管理员共用，阅卷员只能访问分配给自己的任务 */
@Controller('admin/grading-tasks')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('GRADER', 'EXAM_ADMIN')
export class GradingController {
  constructor(private readonly grading: GradingService) {}

  @Get()
  list(@Query() query: QueryGradingTaskDto, @CurrentActor() actor: RequestActor) {
    return this.grading.list(query, actor);
  }

  @Get('graders')
  graders() {
    return this.grading.graders();
  }

  @Post('assign')
  @HttpCode(HttpStatus.OK)
  @Roles('EXAM_ADMIN')
  assign(@Body() dto: AssignGradingDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.grading.assign(dto.taskIds, dto.graderAdminId, actor.id, req.requestId ?? null);
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.grading.detail(id, actor);
  }

  @Post(':id/grade')
  @HttpCode(HttpStatus.OK)
  grade(@Param('id') id: string, @Body() dto: GradeTaskDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.grading.grade(id, dto, actor, req.requestId ?? null);
  }
}
