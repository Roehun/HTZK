import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor, Roles } from '../auth/auth.decorators';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AttemptService } from './attempt.service';
import { CreateExamDto, QueryAttemptDto, QueryExamDto, UpdateExamDto } from './dto/exam.dto';
import { ReviseAttemptScoreDto } from './dto/grading.dto';
import { ExamStatisticsService } from './exam-statistics.service';
import { ExamService } from './exam.service';
import { GradingService } from './grading.service';

@Controller('admin/exams')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('EXAM_ADMIN')
export class ExamController {
  constructor(
    private readonly exams: ExamService,
    private readonly attempts: AttemptService,
    private readonly grading: GradingService,
    private readonly statistics: ExamStatisticsService,
  ) {}

  @Get()
  list(@Query() query: QueryExamDto) {
    return this.exams.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.exams.detail(id);
  }

  @Post()
  create(@Body() dto: CreateExamDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.exams.create(dto, actor.id, req.requestId ?? null);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateExamDto, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.exams.update(id, dto, actor.id, req.requestId ?? null);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.exams.publish(id, actor.id, req.requestId ?? null);
  }

  /** 关闭考试：进行中的作答按已保存答案自动交卷（PRD 9.1） */
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  async close(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    const exam = await this.exams.close(id, actor.id, req.requestId ?? null);
    const autoSubmitted = await this.attempts.autoSubmitByExam(id);
    return { exam, autoSubmitted };
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.exams.remove(id, actor.id, req.requestId ?? null);
  }

  @Get(':id/attempts')
  attemptList(@Param('id') id: string, @Query() query: QueryAttemptDto) {
    return this.attempts.listExamAttempts(id, query.page, query.pageSize);
  }

  @Get(':id/statistics')
  examStatistics(@Param('id') id: string) {
    return this.statistics.examStatistics(id);
  }

  @Get(':id/question-statistics')
  questionStatistics(@Param('id') id: string) {
    return this.statistics.questionStatistics(id);
  }

  @Get(':id/grading-progress')
  gradingProgress(@Param('id') id: string) {
    return this.grading.progress(id);
  }

  @Post(':id/publish-scores')
  @HttpCode(HttpStatus.OK)
  publishScores(@Param('id') id: string, @CurrentActor() actor: RequestActor, @Req() req: Request) {
    return this.attempts.publishScores(id, actor.id, req.requestId ?? null);
  }

  @Post(':id/auto-submit')
  @HttpCode(HttpStatus.OK)
  autoSubmit() {
    return this.attempts.autoSubmitExpired().then((count) => ({ submitted: count }));
  }

  /** 成绩导出：返回 Excel 二进制流，同时写入导出任务与审计 */
  @Get(':id/export-scores')
  async exportScores(
    @Param('id') id: string,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.statistics.exportScores(id, actor.id, req.requestId ?? null);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="exam-${id}-scores.xlsx"`);
    res.send(result.buffer);
  }

  @Post('attempts/:attemptId/revise-score')
  @HttpCode(HttpStatus.OK)
  reviseScore(
    @Param('attemptId') attemptId: string,
    @Body() dto: ReviseAttemptScoreDto,
    @CurrentActor() actor: RequestActor,
    @Req() req: Request,
  ) {
    return this.grading.reviseAnswerScore(
      attemptId,
      dto.questionId,
      dto.revisedScore,
      dto.reason,
      actor.id,
      req.requestId ?? null,
    );
  }

  @Get('attempts/:attemptId/revisions')
  revisions(@Param('attemptId') attemptId: string) {
    return this.grading.revisions(attemptId);
  }
}
