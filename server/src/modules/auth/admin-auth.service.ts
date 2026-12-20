import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AdminUserRole } from '../org/entities/admin-user-role.entity';
import { AdminUser } from '../org/entities/admin-user.entity';
import { Role } from '../org/entities/role.entity';
import { AdminLoginLog } from '../system/entities/admin-login-log.entity';
import { AdminLoginDto } from './dto/admin-login.dto';
import { TokenService } from './token.service';

export interface AdminProfile {
  id: string;
  account: string;
  name: string;
  roles: string[];
  mustChangePassword: boolean;
}

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly tokens: TokenService,
    @InjectRepository(AdminUser) private readonly admins: Repository<AdminUser>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(AdminLoginLog) private readonly loginLogs: Repository<AdminLoginLog>,
  ) {}

  async login(dto: AdminLoginDto, ip: string | null, userAgent: string | null) {
    // 密码哈希为 select: false 字段，登录时显式取出
    const admin = await this.admins
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('admin.account = :account', { account: dto.account })
      .getOne();

    if (!admin) {
      await this.writeLoginLog(null, dto.account, 0, '账号不存在', ip, userAgent);
      throw new BizException(ErrorCode.UNAUTHORIZED, '账号或密码错误', HttpStatus.UNAUTHORIZED);
    }

    const matched = await bcrypt.compare(dto.password, admin.passwordHash);
    if (!matched) {
      await this.writeLoginLog(admin.id, dto.account, 0, '密码错误', ip, userAgent);
      throw new BizException(ErrorCode.UNAUTHORIZED, '账号或密码错误', HttpStatus.UNAUTHORIZED);
    }

    if (admin.status !== 1) {
      await this.writeLoginLog(admin.id, dto.account, 0, '账号已停用', ip, userAgent);
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系系统管理员', HttpStatus.FORBIDDEN);
    }

    const codes = await this.findRoleCodes(admin.id);
    await this.admins.update(admin.id, { lastLoginAt: new Date(), lastLoginIp: ip });
    await this.writeLoginLog(admin.id, dto.account, 1, null, ip, userAgent);

    return {
      token: await this.tokens.signAdmin(admin.id),
      expiresIn: this.tokens.adminExpiresIn,
      admin: {
        id: admin.id,
        account: admin.account,
        name: admin.name,
        roles: codes,
        mustChangePassword: admin.mustChangePassword === 1,
      } satisfies AdminProfile,
    };
  }

  async profile(adminId: string): Promise<AdminProfile> {
    const admin = await this.admins.findOne({ where: { id: adminId } });
    if (!admin) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    if (admin.status !== 1) {
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系系统管理员', HttpStatus.FORBIDDEN);
    }
    return {
      id: admin.id,
      account: admin.account,
      name: admin.name,
      roles: await this.findRoleCodes(admin.id),
      mustChangePassword: admin.mustChangePassword === 1,
    };
  }

  private async findRoleCodes(adminId: string): Promise<string[]> {
    const rows = await this.roles
      .createQueryBuilder('role')
      .innerJoin(AdminUserRole, 'ur', 'ur.role_id = role.id')
      .where('ur.admin_user_id = :adminId', { adminId })
      .select('role.code', 'code')
      .getRawMany<{ code: string }>();
    return rows.map((row) => row.code);
  }

  /** 登录日志：失败原因留档，便于排查暴力破解与账号异常 */
  private async writeLoginLog(
    adminUserId: string | null,
    account: string,
    result: number,
    failReason: string | null,
    ip: string | null,
    userAgent: string | null,
  ): Promise<void> {
    await this.loginLogs.insert({
      adminUserId,
      account,
      result,
      failReason,
      ip,
      userAgent: userAgent?.slice(0, 300) ?? null,
    });
  }
}
