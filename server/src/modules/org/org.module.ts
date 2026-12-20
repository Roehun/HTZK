import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { ImportTask } from '../system/entities/import-task.entity';
import { SystemModule } from '../system/system.module';
import { DepartmentController } from './department.controller';
import { DepartmentService } from './department.service';
import { EmployeeController } from './employee.controller';
import { EmployeeImportService } from './employee-import.service';
import { EmployeeService } from './employee.service';
import { Department } from './entities/department.entity';
import { EmployeeWechatBinding } from './entities/employee-wechat-binding.entity';
import { Employee } from './entities/employee.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Department, Employee, EmployeeWechatBinding, ImportTask]),
    AuthModule,
    SystemModule,
  ],
  controllers: [DepartmentController, EmployeeController],
  providers: [DepartmentService, EmployeeService, EmployeeImportService],
  exports: [DepartmentService, EmployeeService, EmployeeImportService],
})
export class OrgModule {}
