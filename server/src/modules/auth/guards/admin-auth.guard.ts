import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { BizException } from '../../../common/errors/biz.exception';
import { ErrorCode } from '../../../common/errors/error-code';
import { AdminUserRole } from '../../org/entities/admin-user-role.entity';
import { AdminUser } from '../../org/entities/admin-user.entity';
import { Role } from '../../org/entities/role.entity';
import { TokenType } from '../auth.constants';
import { TokenService } from '../token.service';

/** 管理端鉴权：每次请求都回查账号状态与角色，停用后立即生效 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    @InjectRepository(AdminUser) private readonly admins: Repository<AdminUser>,
    @InjectRepository(AdminUserRole) private readonly adminRoles: Repository<AdminUserRole>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const payload = await this.tokens.verify(request, TokenType.ADMIN);

    const admin = await this.admins.findOne({ where: { id: payload.sub } });
    if (!admin) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    if (admin.status !== 1) {
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系系统管理员', HttpStatus.FORBIDDEN);
    }

    const rows = await this.roles
      .createQueryBuilder('role')
      .innerJoin(AdminUserRole, 'ur', 'ur.role_id = role.id')
      .where('ur.admin_user_id = :adminId', { adminId: admin.id })
      .select('role.code', 'code')
      .getRawMany<{ code: string }>();

    request.actor = { type: 'ADMIN', id: admin.id, roles: rows.map((row) => row.code) };
    return true;
  }
}
