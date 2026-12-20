import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor } from '../auth/auth.decorators';
import { EmployeeAuthGuard } from '../auth/guards/employee-auth.guard';
import { AttemptService } from './attempt.service';
import { QueryAttemptDto, SaveAnswersDto } from './dto/exam.dto';

/** 员工端考试：列表、进入、作答、自动保存、交卷与成绩（EXAM-05 ~ EXAM-09） */
@Controller('employee')
@UseGuards(EmployeeAuthGuard)
export class EmployeeExamController {
  constructor(private readonly attempts: AttemptService) {}

  @Get('exams')
  listExams(
    @CurrentActor() actor: RequestActor,
    @Query() query: QueryAttemptDto,
  ) {
    return this.attempts.listMyExams(actor.id, query.page, query.pageSize);
  }

  @Get('exams/:id')
  intro(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.attempts.intro(id, actor.id);
  }

  /** 进入考试：重复点击返回进行中的同一条作答记录 */
  @Post('exams/:id/attempts')
  @HttpCode(HttpStatus.OK)
  enter(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.attempts.enter(id, actor.id);
  }

  @Get('attempts')
  results(@CurrentActor() actor: RequestActor, @Query() query: QueryAttemptDto) {
    return this.attempts.listMyResults(actor.id, query);
  }

  @Get('attempts/:id')
  getAttempt(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.attempts.getAttempt(id, actor.id);
  }

  @Patch('attempts/:id/answers')
  saveAnswers(@Param('id') id: string, @Body() dto: SaveAnswersDto, @CurrentActor() actor: RequestActor) {
    return this.attempts.saveAnswers(id, actor.id, dto);
  }

  @Post('attempts/:id/submit')
  @HttpCode(HttpStatus.OK)
  submit(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.attempts.submit(id, actor.id);
  }

  @Get('attempts/:id/result')
  result(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.attempts.result(id, actor.id);
  }
}
