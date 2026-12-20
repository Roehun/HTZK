import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { Department } from '../org/entities/department.entity';
import { EmployeeWechatBinding } from '../org/entities/employee-wechat-binding.entity';
import { Employee } from '../org/entities/employee.entity';
import { TokenType } from './auth.constants';
import { BindEmployeeDto } from './dto/bind-employee.dto';
import { WechatLoginDto } from './dto/wechat-login.dto';
import { TokenService } from './token.service';
import { WechatService } from './wechat/wechat.service';

export interface EmployeeProfile {
  id: string;
  employeeNo: string;
  name: string;
  phone: string;
  departmentId: string;
  departmentName: string | null;
  position: string | null;
  dataSource: string;
  syncedAt: Date | null;
}

@Injectable()
export class EmployeeAuthService {
  constructor(
    private readonly tokens: TokenService,
    private readonly wechat: WechatService,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(EmployeeWechatBinding) private readonly bindings: Repository<EmployeeWechatBinding>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
  ) {}

  /** 微信授权登录：已绑定直接登录，未绑定下发短时效绑定凭证 */
  async wechatLogin(dto: WechatLoginDto) {
    const session = await this.wechat.code2Session(dto.code);

    const binding = await this.bindings.findOne({ where: { openId: session.openId, status: 1 } });
    if (!binding) {
      return { bound: false as const, ticket: await this.tokens.signBind(session.openId, session.unionId) };
    }

    const employee = await this.employees.findOne({ where: { id: binding.employeeId } });
    if (!employee) {
      throw new BizException(ErrorCode.CONFLICT, '绑定关系异常，请联系管理员处理', HttpStatus.CONFLICT);
    }
    this.assertActive(employee);

    return {
      bound: true as const,
      token: await this.tokens.signEmployee(employee.id),
      expiresIn: this.tokens.employeeExpiresIn,
      profile: await this.toProfile(employee),
    };
  }

  /** 员工绑定：工号与手机号必须匹配同一有效员工（AUTH-02），绑定关系对微信身份唯一 */
  async bind(dto: BindEmployeeDto) {
    const ticket = await this.tokens.verifyRaw(dto.ticket, TokenType.BIND);
    const openId = ticket.oid;
    if (!openId) {
      throw new BizException(ErrorCode.TOKEN_INVALID, '绑定凭证无效，请重新进入小程序', HttpStatus.UNAUTHORIZED);
    }

    const employee = await this.employees.findOne({ where: { employeeNo: dto.employeeNo.trim() } });
    if (!employee || employee.phone.trim() !== dto.phone.trim()) {
      throw new BizException(ErrorCode.PARAM_INVALID, '工号与手机号不匹配，请核对后重试');
    }
    this.assertActive(employee);

    const boundByOpenId = await this.bindings.findOne({ where: { openId, status: 1 } });
    if (boundByOpenId && boundByOpenId.employeeId !== employee.id) {
      throw new BizException(ErrorCode.CONFLICT, '该微信已绑定其他员工，请联系管理员处理', HttpStatus.CONFLICT);
    }
    const boundByEmployee = await this.bindings.findOne({ where: { employeeId: employee.id, status: 1 } });
    if (boundByEmployee && boundByEmployee.openId !== openId) {
      throw new BizException(ErrorCode.CONFLICT, '该员工已绑定其他微信，请联系管理员处理', HttpStatus.CONFLICT);
    }

    if (!boundByOpenId) {
      try {
        await this.bindings.insert({ employeeId: employee.id, openId, unionId: ticket.unionId ?? null });
      } catch (error) {
        // uk_active_employee / uk_active_open_id 冲突：并发重复绑定，按已绑定处理
        if (isDuplicateEntry(error)) {
          throw new BizException(ErrorCode.CONFLICT, '绑定冲突，请重新进入小程序', HttpStatus.CONFLICT);
        }
        throw error;
      }
    }

    return {
      token: await this.tokens.signEmployee(employee.id),
      expiresIn: this.tokens.employeeExpiresIn,
      profile: await this.toProfile(employee),
    };
  }

  async profile(employeeId: string): Promise<EmployeeProfile> {
    const employee = await this.employees.findOne({ where: { id: employeeId } });
    if (!employee) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    this.assertActive(employee);
    return this.toProfile(employee);
  }

  private assertActive(employee: Employee): void {
    if (employee.status !== 1) {
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系管理员', HttpStatus.FORBIDDEN);
    }
  }

  private async toProfile(employee: Employee): Promise<EmployeeProfile> {
    const department = await this.departments.findOne({
      where: { id: employee.departmentId },
      select: ['id', 'name'],
    });
    return {
      id: employee.id,
      employeeNo: employee.employeeNo,
      name: employee.name,
      phone: employee.phone,
      departmentId: employee.departmentId,
      departmentName: department?.name ?? null,
      position: employee.position,
      dataSource: employee.dataSource,
      syncedAt: employee.syncedAt,
    };
  }
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}
