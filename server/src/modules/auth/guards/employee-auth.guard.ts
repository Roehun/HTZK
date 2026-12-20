import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { BizException } from '../../../common/errors/biz.exception';
import { ErrorCode } from '../../../common/errors/error-code';
import { Employee } from '../../org/entities/employee.entity';
import { TokenType } from '../auth.constants';
import { TokenService } from '../token.service';

/** 员工端鉴权：绑定临时凭证不可访问业务接口；停用员工立即拒绝（AUTH-04） */
@Injectable()
export class EmployeeAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const payload = await this.tokens.verify(request, TokenType.EMPLOYEE);

    const employee = await this.employees.findOne({ where: { id: payload.sub } });
    if (!employee) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    if (employee.status !== 1) {
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系管理员', HttpStatus.FORBIDDEN);
    }

    request.actor = { type: 'EMPLOYEE', id: employee.id, roles: [] };
    return true;
  }
}
