import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { DocumentReadLog } from '../document/entities/document-read-log.entity';
import { Document } from '../document/entities/document.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { GradingTask } from '../exam/entities/grading-task.entity';
import { Paper } from '../exam/entities/paper.entity';
import { Department } from '../org/entities/department.entity';
import { AdminUserRole } from '../org/entities/admin-user-role.entity';
import { AdminUser } from '../org/entities/admin-user.entity';
import { Employee } from '../org/entities/employee.entity';
import { PhoneChangeLog } from '../org/entities/phone-change-log.entity';
import { Role } from '../org/entities/role.entity';
import { FavoriteQuestion } from '../practice/entities/favorite-question.entity';
import { WrongQuestion } from '../practice/entities/wrong-question.entity';
import { Question } from '../question/entities/question.entity';
import { AuditService } from './audit.service';
import { AdminUserService } from './admin-user.service';
import { EmployeeProfileService } from './employee-profile.service';
import { AdminLoginLog } from './entities/admin-login-log.entity';
import { AuditLog } from './entities/audit-log.entity';
import { ExportTask } from './entities/export-task.entity';
import { ImportTask } from './entities/import-task.entity';
import { SmsVerification } from './entities/sms-verification.entity';
import { SystemConfig } from './entities/system-config.entity';
import { SmsService } from './sms.service';
import { SystemConfigService } from './system-config.service';
import { SystemQueryService } from './system-query.service';
import {
  AdminRoleController,
  AdminUserController,
  DashboardController,
  EmployeeProfileController,
  LogController,
  SystemConfigController,
  TaskController,
} from './system.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AuditLog,
      AdminLoginLog,
      ImportTask,
      ExportTask,
      SystemConfig,
      SmsVerification,
      AdminUser,
      AdminUserRole,
      Role,
      Employee,
      Department,
      PhoneChangeLog,
      Question,
      Paper,
      Exam,
      ExamAttempt,
      GradingTask,
      Document,
      DocumentReadLog,
      WrongQuestion,
      FavoriteQuestion,
    ]),
    AuthModule,
  ],
  controllers: [
    AdminUserController,
    AdminRoleController,
    SystemConfigController,
    LogController,
    TaskController,
    DashboardController,
    EmployeeProfileController,
  ],
  providers: [AuditService, SystemConfigService, SmsService, AdminUserService, SystemQueryService, EmployeeProfileService],
  exports: [AuditService, SystemConfigService, SmsService, EmployeeProfileService],
})
export class SystemModule {}
