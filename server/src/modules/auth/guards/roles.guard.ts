import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { BizException } from '../../../common/errors/biz.exception';
import { ErrorCode } from '../../../common/errors/error-code';
import { ROLES_KEY } from '../auth.decorators';

const SUPER_ROLE = 'SYSTEM_ADMIN';

/** 角色校验：必须与 AdminAuthGuard 一起使用，权限取并集，SYSTEM_ADMIN 放行 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!required || required.length === 0) {
      return true;
    }

    const actor = context.switchToHttp().getRequest<Request>().actor;
    if (!actor || actor.type !== 'ADMIN') {
      throw new BizException(ErrorCode.FORBIDDEN, '无权执行该操作', HttpStatus.FORBIDDEN);
    }
    if (actor.roles.includes(SUPER_ROLE) || required.some((role) => actor.roles.includes(role))) {
      return true;
    }
    throw new BizException(ErrorCode.FORBIDDEN, '无权执行该操作', HttpStatus.FORBIDDEN);
  }
}
