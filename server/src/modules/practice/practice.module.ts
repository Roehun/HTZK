import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { QuestionBlankAnswer } from '../question/entities/question-blank-answer.entity';
import { QuestionCategory } from '../question/entities/question-category.entity';
import { QuestionOption } from '../question/entities/question-option.entity';
import { Question } from '../question/entities/question.entity';
import { QuestionModule } from '../question/question.module';
import { SystemModule } from '../system/system.module';
import { FavoriteQuestion } from './entities/favorite-question.entity';
import { PracticeAnswer } from './entities/practice-answer.entity';
import { PracticeProgress } from './entities/practice-progress.entity';
import { PracticeSession } from './entities/practice-session.entity';
import { WrongQuestion } from './entities/wrong-question.entity';
import { PracticeController } from './practice.controller';
import { PracticeService } from './practice.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PracticeSession,
      PracticeAnswer,
      PracticeProgress,
      WrongQuestion,
      FavoriteQuestion,
      Question,
      QuestionOption,
      QuestionBlankAnswer,
      QuestionCategory,
    ]),
    AuthModule,
    SystemModule,
    QuestionModule,
  ],
  controllers: [PracticeController],
  providers: [PracticeService],
  exports: [PracticeService],
})
export class PracticeModule {}
