import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { RequestActor } from '../../common/types/request.types';

/** 取当前登录主体（由 AdminAuthGuard / EmployeeAuthGuard 注入） */
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): RequestActor => {
  return ctx.switchToHttp().getRequest().actor;
});

export const ROLES_KEY = 'required_roles';

/** 管理端接口角色要求；SYSTEM_ADMIN 视为拥有全部权限 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
