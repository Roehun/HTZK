import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { DepartmentService } from './department.service';
import { CreateEmployeeDto, QueryEmployeeDto, UpdateEmployeeDto } from './dto/employee.dto';
import { Department } from './entities/department.entity';
import { EmployeeWechatBinding } from './entities/employee-wechat-binding.entity';
import { Employee } from './entities/employee.entity';

export interface EmployeeView {
  id: string;
  employeeNo: string;
  name: string;
  phone: string;
  departmentId: string;
  departmentName: string | null;
  position: string | null;
  status: number;
  dataSource: string;
  syncedAt: Date | null;
  remark: string | null;
  createdAt: Date;
}

export interface EmployeeDetailView extends EmployeeView {
  /** 是否已有有效的微信绑定，便于管理员判断员工能否直接登录 */
  wechatBound: boolean;
}

export interface EmployeePage {
  items: EmployeeView[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class EmployeeService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(EmployeeWechatBinding) private readonly bindings: Repository<EmployeeWechatBinding>,
    private readonly departmentService: DepartmentService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryEmployeeDto): Promise<EmployeePage> {
    const qb = this.employees.createQueryBuilder('employee');

    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere('(employee.employeeNo LIKE :keyword OR employee.name LIKE :keyword OR employee.phone LIKE :keyword)', {
        keyword: `%${keyword}%`,
      });
    }
    if (query.departmentId) {
      const departmentIds = query.includeChildren
        ? await this.departmentService.collectDescendantIds(query.departmentId)
        : [query.departmentId];
      qb.andWhere('employee.departmentId IN (:...departmentIds)', { departmentIds });
    }
    if (query.status !== undefined) {
      qb.andWhere('employee.status = :status', { status: query.status });
    }
    if (query.dataSource) {
      qb.andWhere('employee.dataSource = :dataSource', { dataSource: query.dataSource });
    }

    qb.orderBy('employee.createdAt', 'DESC')
      .addOrderBy('employee.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const departmentNames = await this.loadDepartmentNames(rows.map((row) => row.departmentId));

    return {
      items: rows.map((row) => this.toView(row, departmentNames.get(row.departmentId) ?? null)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async detail(id: string): Promise<EmployeeDetailView> {
    const employee = await this.findOrFail(id);
    const view = await this.toDetailView(employee);
    return view;
  }

  async create(dto: CreateEmployeeDto, operatorId: string, requestId: string | null): Promise<EmployeeDetailView> {
    const employeeNo = dto.employeeNo.trim();
    await this.assertEmployeeNoAvailable(employeeNo, null);
    await this.assertDepartmentUsable(dto.departmentId);

    const saved = await this.employees.save(
      this.employees.create({
        employeeNo,
        name: dto.name.trim(),
        phone: dto.phone?.trim() ?? '',
        departmentId: dto.departmentId,
        position: dto.position?.trim() || null,
        remark: dto.remark?.trim() || null,
        status: dto.status ?? 1,
        dataSource: 'MANUAL',
        syncedAt: null,
      }),
    );

    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'CREATE',
      targetType: 'EMPLOYEE',
      targetId: saved.id,
      after: this.snapshot(saved),
      requestId,
    });
    return this.toDetailView(saved);
  }

  async update(
    id: string,
    dto: UpdateEmployeeDto,
    operatorId: string,
    requestId: string | null,
  ): Promise<EmployeeDetailView> {
    const employee = await this.findOrFail(id);
    const before = this.snapshot(employee);

    if (dto.employeeNo !== undefined && dto.employeeNo.trim() !== employee.employeeNo) {
      const employeeNo = dto.employeeNo.trim();
      await this.assertEmployeeNoAvailable(employeeNo, employee.id);
      employee.employeeNo = employeeNo;
    }
    if (dto.departmentId !== undefined && dto.departmentId !== employee.departmentId) {
      await this.assertDepartmentUsable(dto.departmentId);
      employee.departmentId = dto.departmentId;
    }
    if (dto.name !== undefined) {
      employee.name = dto.name.trim();
    }
    if (dto.phone !== undefined) {
      employee.phone = dto.phone.trim();
    }
    if (dto.position !== undefined) {
      employee.position = dto.position.trim() || null;
    }
    if (dto.remark !== undefined) {
      employee.remark = dto.remark.trim() || null;
    }

    const saved = await this.employees.save(employee);
    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'UPDATE',
      targetType: 'EMPLOYEE',
      targetId: saved.id,
      before,
      after: this.snapshot(saved),
      requestId,
    });
    return this.toDetailView(saved);
  }

  /** 停用后员工后续请求由 EmployeeAuthGuard 立即拒绝，绑定关系保留以便恢复 */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null): Promise<EmployeeDetailView> {
    const employee = await this.findOrFail(id);
    if (employee.status !== status) {
      const before = this.snapshot(employee);
      employee.status = status;
      const saved = await this.employees.save(employee);
      await this.audit.record({
        operatorId,
        module: 'ORG',
        action: 'UPDATE',
        targetType: 'EMPLOYEE',
        targetId: saved.id,
        before,
        after: this.snapshot(saved),
        requestId,
      });
      return this.toDetailView(saved);
    }
    return this.toDetailView(employee);
  }

  private async findOrFail(id: string): Promise<Employee> {
    const employee = await this.employees.findOne({ where: { id } });
    if (!employee) {
      throw new BizException(ErrorCode.NOT_FOUND, '员工不存在', HttpStatus.NOT_FOUND);
    }
    return employee;
  }

  private async assertEmployeeNoAvailable(employeeNo: string, selfId: string | null): Promise<void> {
    const existing = await this.employees.findOne({ where: { employeeNo } });
    if (existing && existing.id !== selfId) {
      throw new BizException(ErrorCode.CONFLICT, '工号已存在', HttpStatus.CONFLICT);
    }
  }

  private async assertDepartmentUsable(departmentId: string): Promise<Department> {
    const department = await this.departments.findOne({ where: { id: departmentId } });
    if (!department) {
      throw new BizException(ErrorCode.PARAM_INVALID, '部门不存在');
    }
    if (department.status !== 1) {
      throw new BizException(ErrorCode.CONFLICT, '部门已停用，请先选择启用中的部门', HttpStatus.CONFLICT);
    }
    return department;
  }

  private async loadDepartmentNames(departmentIds: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(departmentIds)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.departments.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async toDetailView(employee: Employee): Promise<EmployeeDetailView> {
    const departmentNames = await this.loadDepartmentNames([employee.departmentId]);
    const bound = await this.bindings.exists({ where: { employeeId: employee.id, status: 1 } });
    return {
      ...this.toView(employee, departmentNames.get(employee.departmentId) ?? null),
      wechatBound: bound,
    };
  }

  private toView(employee: Employee, departmentName: string | null): EmployeeView {
    return {
      id: employee.id,
      employeeNo: employee.employeeNo,
      name: employee.name,
      phone: employee.phone,
      departmentId: employee.departmentId,
      departmentName,
      position: employee.position,
      status: employee.status,
      dataSource: employee.dataSource,
      syncedAt: employee.syncedAt,
      remark: employee.remark,
      createdAt: employee.createdAt,
    };
  }

  private snapshot(employee: Employee): Record<string, unknown> {
    return {
      employeeNo: employee.employeeNo,
      name: employee.name,
      phone: employee.phone,
      departmentId: employee.departmentId,
      position: employee.position,
      status: employee.status,
      remark: employee.remark,
    };
  }
}
