import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AdminUser } from '../org/entities/admin-user.entity';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { QuestionModule } from '../question/question.module';
import { Question } from '../question/entities/question.entity';
import { ExportTask } from '../system/entities/export-task.entity';
import { SystemModule } from '../system/system.module';
import { AttemptService } from './attempt.service';
import { EmployeeExamController } from './employee-exam.controller';
import { ExamAnswer } from './entities/exam-answer.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamScope } from './entities/exam-scope.entity';
import { Exam } from './entities/exam.entity';
import { GradeRevision } from './entities/grade-revision.entity';
import { GradingRecord } from './entities/grading-record.entity';
import { GradingTask } from './entities/grading-task.entity';
import { PaperQuestion } from './entities/paper-question.entity';
import { PaperSnapshot } from './entities/paper-snapshot.entity';
import { Paper } from './entities/paper.entity';
import { ExamAutoSubmitService } from './exam-auto-submit.service';
import { ExamStatisticsService } from './exam-statistics.service';
import { ExamController } from './exam.controller';
import { ExamService } from './exam.service';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';
import { PaperController } from './paper.controller';
import { PaperService } from './paper.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Paper,
      PaperQuestion,
      PaperSnapshot,
      Exam,
      ExamScope,
      ExamAttempt,
      ExamAnswer,
      GradingTask,
      GradingRecord,
      GradeRevision,
      ExportTask,
      AdminUser,
      Employee,
      Department,
      Question,
    ]),
    AuthModule,
    SystemModule,
    QuestionModule,
  ],
  controllers: [PaperController, ExamController, EmployeeExamController, GradingController],
  providers: [PaperService, ExamService, AttemptService, GradingService, ExamStatisticsService, ExamAutoSubmitService],
  exports: [PaperService, ExamService, AttemptService, GradingService, ExamStatisticsService],
})
export class ExamModule {}
