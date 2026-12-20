import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { Department } from './entities/department.entity';
import { Employee } from './entities/employee.entity';

export interface DepartmentView {
  id: string;
  parentId: string;
  name: string;
  code: string | null;
  sortNo: number;
  status: number;
  employeeCount: number;
  activeEmployeeCount: number;
}

export interface DepartmentTreeNode extends DepartmentView {
  children: DepartmentTreeNode[];
}

@Injectable()
export class DepartmentService {
  constructor(
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly audit: AuditService,
  ) {}

  /** 部门树：按 sortNo 排序，附带部门人数（含在职人数）便于后台展示 */
  async tree(): Promise<DepartmentTreeNode[]> {
    const rows = await this.departments.find({ order: { sortNo: 'ASC', id: 'ASC' } });
    const counts = await this.employees
      .createQueryBuilder('employee')
      .select('employee.departmentId', 'departmentId')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN employee.status = 1 THEN 1 ELSE 0 END)', 'active')
      .groupBy('employee.departmentId')
      .getRawMany<{ departmentId: string; total: string; active: string | null }>();

    const countMap = new Map(counts.map((row) => [String(row.departmentId), Number(row.total)]));
    const activeMap = new Map(counts.map((row) => [String(row.departmentId), Number(row.active ?? 0)]));

    const nodes = new Map<string, DepartmentTreeNode>();
    for (const row of rows) {
      nodes.set(row.id, {
        id: row.id,
        parentId: row.parentId,
        name: row.name,
        code: row.code,
        sortNo: row.sortNo,
        status: row.status,
        employeeCount: countMap.get(row.id) ?? 0,
        activeEmployeeCount: activeMap.get(row.id) ?? 0,
        children: [],
      });
    }

    const roots: DepartmentTreeNode[] = [];
    for (const node of nodes.values()) {
      const parent = node.parentId === '0' ? undefined : nodes.get(node.parentId);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async create(dto: CreateDepartmentDto, operatorId: string, requestId: string | null): Promise<DepartmentView> {
    const parentId = dto.parentId ?? '0';
    if (parentId !== '0') {
      await this.getEnabledParent(parentId);
    }
    const code = dto.code?.trim();
    if (code) {
      await this.assertCodeAvailable(code, null);
    }

    const saved = await this.departments.save(
      this.departments.create({
        name: dto.name.trim(),
        parentId,
        code: code ?? null,
        sortNo: dto.sortNo ?? 0,
        status: 1,
      }),
    );

    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'CREATE',
      targetType: 'DEPARTMENT',
      targetId: saved.id,
      after: this.snapshot(saved),
      requestId,
    });
    return this.toView(saved, 0, 0);
  }

  async update(
    id: string,
    dto: UpdateDepartmentDto,
    operatorId: string,
    requestId: string | null,
  ): Promise<DepartmentView> {
    const department = await this.findOrFail(id);
    const before = this.snapshot(department);

    if (dto.parentId !== undefined && dto.parentId !== department.parentId) {
      await this.assertCanMove(department.id, dto.parentId);
      department.parentId = dto.parentId;
    }
    if (dto.code !== undefined && dto.code.trim() !== department.code) {
      const code = dto.code.trim();
      await this.assertCodeAvailable(code, department.id);
      department.code = code;
    }
    if (dto.name !== undefined) {
      department.name = dto.name.trim();
    }
    if (dto.sortNo !== undefined) {
      department.sortNo = dto.sortNo;
    }

    const saved = await this.departments.save(department);
    const counts = await this.countEmployees(saved.id);
    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'UPDATE',
      targetType: 'DEPARTMENT',
      targetId: saved.id,
      before,
      after: this.snapshot(saved),
      requestId,
    });
    return this.toView(saved, counts.total, counts.active);
  }

  /** 启停用：停用前校验下级部门与在职员工，避免留下无法归属的关联数据（ORG-01） */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null): Promise<DepartmentView> {
    const department = await this.findOrFail(id);
    if (department.status === status) {
      const counts = await this.countEmployees(department.id);
      return this.toView(department, counts.total, counts.active);
    }

    if (status === 1 && department.parentId !== '0') {
      await this.getEnabledParent(department.parentId);
    }
    if (status === 0) {
      const activeChildren = await this.departments.count({ where: { parentId: department.id, status: 1 } });
      if (activeChildren > 0) {
        throw new BizException(ErrorCode.CONFLICT, '存在启用中的下级部门，请先停用下级部门', HttpStatus.CONFLICT);
      }
      const activeEmployees = await this.employees.count({ where: { departmentId: department.id, status: 1 } });
      if (activeEmployees > 0) {
        throw new BizException(ErrorCode.CONFLICT, '部门下仍有在职员工，请先调整员工所属部门', HttpStatus.CONFLICT);
      }
    }

    const before = this.snapshot(department);
    department.status = status;
    const saved = await this.departments.save(department);
    const counts = await this.countEmployees(saved.id);
    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'UPDATE',
      targetType: 'DEPARTMENT',
      targetId: saved.id,
      before,
      after: this.snapshot(saved),
      requestId,
    });
    return this.toView(saved, counts.total, counts.active);
  }

  /** 员工列表按部门筛选时复用：返回该部门及全部下级部门ID */
  async collectDescendantIds(departmentId: string): Promise<string[]> {
    const rows = await this.departments.find({ select: ['id', 'parentId'] });
    const childrenMap = new Map<string, string[]>();
    for (const row of rows) {
      const list = childrenMap.get(row.parentId) ?? [];
      list.push(row.id);
      childrenMap.set(row.parentId, list);
    }

    const result: string[] = [];
    const queue = [departmentId];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      result.push(current);
      queue.push(...(childrenMap.get(current) ?? []));
    }
    return result;
  }

  async findOrFail(id: string): Promise<Department> {
    const department = await this.departments.findOne({ where: { id } });
    if (!department) {
      throw new BizException(ErrorCode.NOT_FOUND, '部门不存在', HttpStatus.NOT_FOUND);
    }
    return department;
  }

  private async getEnabledParent(parentId: string): Promise<Department> {
    const parent = await this.departments.findOne({ where: { id: parentId } });
    if (!parent) {
      throw new BizException(ErrorCode.PARAM_INVALID, '上级部门不存在');
    }
    if (parent.status !== 1) {
      throw new BizException(ErrorCode.CONFLICT, '上级部门已停用，请先启用上级部门', HttpStatus.CONFLICT);
    }
    return parent;
  }

  private async assertCodeAvailable(code: string, selfId: string | null): Promise<void> {
    const existing = await this.departments.findOne({ where: { code } });
    if (existing && existing.id !== selfId) {
      throw new BizException(ErrorCode.CONFLICT, '部门编码已存在', HttpStatus.CONFLICT);
    }
  }

  /** 移动部门时禁止成环：新上级不能是自己或自己的下级 */
  private async assertCanMove(id: string, newParentId: string): Promise<void> {
    if (newParentId === id) {
      throw new BizException(ErrorCode.PARAM_INVALID, '上级部门不能是自身');
    }
    if (newParentId === '0') {
      return;
    }
    await this.getEnabledParent(newParentId);
    const descendants = await this.collectDescendantIds(id);
    if (descendants.includes(newParentId)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '不能将部门移动到自己的下级部门');
    }
  }

  private async countEmployees(departmentId: string): Promise<{ total: number; active: number }> {
    const total = await this.employees.count({ where: { departmentId } });
    const active = await this.employees.count({ where: { departmentId, status: 1 } });
    return { total, active };
  }

  private toView(department: Department, total: number, active: number): DepartmentView {
    return {
      id: department.id,
      parentId: department.parentId,
      name: department.name,
      code: department.code,
      sortNo: department.sortNo,
      status: department.status,
      employeeCount: total,
      activeEmployeeCount: active,
    };
  }

  private snapshot(department: Department): Record<string, unknown> {
    return {
      name: department.name,
      code: department.code,
      parentId: department.parentId,
      sortNo: department.sortNo,
      status: department.status,
    };
  }
}
