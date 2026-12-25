import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor } from '../auth/auth.decorators';
import { EmployeeAuthGuard } from '../auth/guards/employee-auth.guard';
import {
  AddFavoriteDto,
  CreatePracticeSessionDto,
  PracticeAnswerItemDto,
  QueryFavoriteDto,
  QueryPracticeSessionDto,
  QueryWrongQuestionDto,
  SubmitPracticeAnswersDto,
} from './dto/practice.dto';
import { PracticeService } from './practice.service';

/** 员工端练习与学习簿（PRD 7.2 / LEARN-01 ~ LEARN-07） */
@Controller('employee')
@UseGuards(EmployeeAuthGuard)
export class PracticeController {
  constructor(private readonly practice: PracticeService) {}

  @Get('practice/categories')
  categories() {
    return this.practice.categoryList();
  }

  @Get('practice/papers')
  papers() {
    return this.practice.paperList();
  }

  @Get('practice/progress')
  progress(@CurrentActor() actor: RequestActor) {
    return this.practice.progressList(actor.id);
  }

  @Get('practice/sessions')
  sessions(@Query() query: QueryPracticeSessionDto, @CurrentActor() actor: RequestActor) {
    return this.practice.mySessions(query, actor.id);
  }

  @Post('practice/sessions')
  create(@Body() dto: CreatePracticeSessionDto, @CurrentActor() actor: RequestActor) {
    return this.practice.createSession(dto, actor.id);
  }

  @Get('practice/sessions/:id')
  detail(@Param('id') id: string, @CurrentActor() actor: RequestActor) {
    return this.practice.sessionDetail(id, actor.id);
  }

  /** 单题作答：即时返回对错、标准答案与解析 */
  @Put('practice/sessions/:id/answers')
  @HttpCode(HttpStatus.OK)
  answer(@Param('id') id: string, @Body() dto: PracticeAnswerItemDto, @CurrentActor() actor: RequestActor) {
    return this.practice.answer(id, dto.questionId, dto.answer, actor.id);
  }

  @Post('practice/sessions/:id/submit')
  @HttpCode(HttpStatus.OK)
  submit(@Param('id') id: string, @Body() dto: SubmitPracticeAnswersDto, @CurrentActor() actor: RequestActor) {
    return this.practice.submit(id, dto, actor.id);
  }

  @Get('wrong-questions')
  wrongList(@Query() query: QueryWrongQuestionDto, @CurrentActor() actor: RequestActor) {
    return this.practice.wrongList(query, actor.id);
  }

  @Patch('wrong-questions/:questionId/master')
  @HttpCode(HttpStatus.OK)
  master(@Param('questionId') questionId: string, @CurrentActor() actor: RequestActor) {
    return this.practice.masterWrong(questionId, actor.id);
  }

  @Get('favorites')
  favorites(@Query() query: QueryFavoriteDto, @CurrentActor() actor: RequestActor) {
    return this.practice.favoriteList(query, actor.id);
  }

  @Post('favorites/:questionId')
  @HttpCode(HttpStatus.OK)
  addFavorite(
    @Param('questionId') questionId: string,
    @Body() dto: AddFavoriteDto,
    @CurrentActor() actor: RequestActor,
  ) {
    return this.practice.addFavorite(questionId, dto.source ?? 'PRACTICE', actor.id);
  }

  @Delete('favorites/:questionId')
  removeFavorite(@Param('questionId') questionId: string, @CurrentActor() actor: RequestActor) {
    return this.practice.removeFavorite(questionId, actor.id);
  }
}
