import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { PaperQuestion } from '../exam/entities/paper-question.entity';
import { ImportTask } from '../system/entities/import-task.entity';
import { SystemModule } from '../system/system.module';
import { QuestionBlankAnswer } from './entities/question-blank-answer.entity';
import { QuestionCategory } from './entities/question-category.entity';
import { QuestionOption } from './entities/question-option.entity';
import { QuestionRubric } from './entities/question-rubric.entity';
import { Question } from './entities/question.entity';
import { QuestionCategoryController } from './question-category.controller';
import { QuestionCategoryService } from './question-category.service';
import { QuestionImportService } from './question-import.service';
import { QuestionController } from './question.controller';
import { QuestionService } from './question.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Question,
      QuestionCategory,
      QuestionOption,
      QuestionBlankAnswer,
      QuestionRubric,
      PaperQuestion,
      ImportTask,
    ]),
    AuthModule,
    SystemModule,
  ],
  controllers: [QuestionCategoryController, QuestionController],
  providers: [QuestionCategoryService, QuestionService, QuestionImportService],
  exports: [QuestionCategoryService, QuestionService],
})
export class QuestionModule {}
