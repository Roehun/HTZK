import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DepartmentService } from '../org/department.service';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { DocumentGrant, DocumentScopeType } from './entities/document-grant.entity';
import { Document } from './entities/document.entity';

/**
 * 公文可见范围判定：列表、详情、搜索、预览与下载共用同一套规则（PRD 9.2）。
 * 可见性同时满足：已发布、处于有效期、员工账号有效、命中授权范围。
 */
@Injectable()
export class DocumentAccessService {
  constructor(
    @InjectRepository(DocumentGrant) private readonly grants: Repository<DocumentGrant>,
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    private readonly departmentService: DepartmentService,
  ) {}

  /** 命中当前员工的公文ID集合，供列表与搜索做权限过滤 */
  async visibleDocumentIds(employee: Employee): Promise<string[]> {
    const all = await this.grants.find();
    if (all.length === 0) {
      return [];
    }
    const ancestors = await this.ancestorDepartmentIds(employee.departmentId);
    const ids = new Set<string>();
    for (const grant of all) {
      if (this.matches(grant, employee, ancestors)) {
        ids.add(String(grant.documentId));
      }
    }
    return [...ids];
  }

  /** 单篇公文的可见性判定，详情、预览与下载前必须调用 */
  async canAccess(document: Document, employee: Employee): Promise<boolean> {
    const grants = await this.grants.find({ where: { documentId: document.id } });
    if (grants.length === 0) {
      return false;
    }
    const ancestors = await this.ancestorDepartmentIds(employee.departmentId);
    return grants.some((grant) => this.matches(grant, employee, ancestors));
  }

  /** 授权范围内的在职员工数，用于阅读统计的分母 */
  async authorizedEmployeeIds(documentId: string): Promise<string[]> {
    const grants = await this.grants.find({ where: { documentId } });
    const result = new Set<string>();
    for (const grant of grants) {
      if (grant.scopeType === DocumentScopeType.ALL) {
        const rows = await this.employees.find({ select: ['id'], where: { status: 1 } });
        rows.forEach((row) => result.add(row.id));
      } else if (grant.scopeType === DocumentScopeType.DEPARTMENT) {
        const departmentIds = grant.includeChildren === 1
          ? await this.departmentService.collectDescendantIds(grant.targetId)
          : [grant.targetId];
        const rows = await this.employees.find({
          select: ['id'],
          where: { departmentId: In(departmentIds), status: 1 },
        });
        rows.forEach((row) => result.add(row.id));
      } else {
        result.add(String(grant.targetId));
      }
    }
    return [...result];
  }

  private matches(grant: DocumentGrant, employee: Employee, ancestors: Set<string>): boolean {
    if (grant.scopeType === DocumentScopeType.ALL) {
      return true;
    }
    if (grant.scopeType === DocumentScopeType.EMPLOYEE) {
      return String(grant.targetId) === employee.id;
    }
    if (grant.scopeType === DocumentScopeType.DEPARTMENT) {
      if (grant.includeChildren === 1) {
        return ancestors.has(String(grant.targetId));
      }
      return String(grant.targetId) === employee.departmentId;
    }
    return false;
  }

  /** 员工所属部门的祖先链（含自身），用于「含下级部门」的授权判定 */
  private async ancestorDepartmentIds(departmentId: string): Promise<Set<string>> {
    const result = new Set<string>();
    if (!departmentId || departmentId === '0') {
      return result;
    }
    let current = departmentId;
    result.add(current);
    // 部门层级有限，逐级向上最多回溯 20 层，防止脏数据造成死循环
    for (let depth = 0; depth < 20; depth += 1) {
      const row = await this.departments.findOne({ where: { id: current }, select: ['id', 'parentId'] });
      const parentId = row?.parentId;
      if (!parentId || parentId === '0' || result.has(parentId)) {
        break;
      }
      result.add(parentId);
      current = parentId;
    }
    return result;
  }
}
