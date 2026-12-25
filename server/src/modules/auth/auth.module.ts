import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminUserRole } from '../org/entities/admin-user-role.entity';
import { AdminUser } from '../org/entities/admin-user.entity';
import { Department } from '../org/entities/department.entity';
import { EmployeeWechatBinding } from '../org/entities/employee-wechat-binding.entity';
import { Employee } from '../org/entities/employee.entity';
import { Role } from '../org/entities/role.entity';
import { AdminLoginLog } from '../system/entities/admin-login-log.entity';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { EmployeeAuthController } from './employee-auth.controller';
import { EmployeeAuthService } from './employee-auth.service';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { EmployeeAuthGuard } from './guards/employee-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { TokenService } from './token.service';
import { WechatService } from './wechat/wechat.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminUser,
      AdminUserRole,
      Role,
      AdminLoginLog,
      Employee,
      EmployeeWechatBinding,
      Department,
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET 未配置');
        }
        return { secret };
      },
    }),
  ],
  controllers: [AdminAuthController, EmployeeAuthController],
  providers: [TokenService, WechatService, AdminAuthService, EmployeeAuthService, AdminAuthGuard, EmployeeAuthGuard, RolesGuard],
  exports: [TypeOrmModule, TokenService, AdminAuthGuard, EmployeeAuthGuard, RolesGuard],
})
export class AuthModule {}
