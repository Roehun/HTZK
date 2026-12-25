import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { basename } from 'node:path';
import { In, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { isExcelFile, resolveStorageKey } from '../../config/storage.config';
import { AuditService } from '../system/audit.service';
import { ImportTask, ImportTaskStatus, ImportTaskType } from '../system/entities/import-task.entity';
import { Department } from './entities/department.entity';
import { Employee } from './entities/employee.entity';

interface RowError {
  row: number;
  reason: string;
}

interface ValidRow {
  row: number;
  employeeNo: string;
  name: string;
  phone: string;
  departmentId: string;
  position: string | null;
  remark: string | null;
}

interface ParsedResult {
  totalRows: number;
  valid: ValidRow[];
  errors: RowError[];
}

const HEADERS = ['工号', '姓名', '部门名称', '岗位', '备注'];
const REQUIRED_HEADERS = ['工号', '姓名'];
const PHONE_PATTERN = /^1[3-9]\d{9}$/;

/**
 * 员工批量导入（ORG-03）：先全量预校验并展示逐行错误，确认后写入。
 * 重复工号一律报错，不做静默覆盖。
 */
@Injectable()
export class EmployeeImportService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(ImportTask) private readonly tasks: Repository<ImportTask>,
    private readonly audit: AuditService,
  ) {}

  /** 导入模板：表头 + 一行示例数据 */
  buildTemplate(): Buffer {
    const worksheet = XLSX.utils.aoa_to_sheet([
      HEADERS,
      ['E1001', '张三', '行政部', '行政专员', '示例行，导入前请删除'],
    ]);
    worksheet['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 30 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '员工导入');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  /** 预校验：解析 + 逐行校验，生成导入任务并返回错误明细，不写员工数据 */
  async preview(file: Express.Multer.File | undefined, operatorId: string, requestId: string | null) {
    if (!file) {
      throw new BizException(ErrorCode.PARAM_INVALID, '请选择要导入的 Excel 文件');
    }
    if (!isExcelFile(file.originalname)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '仅支持 .xlsx 或 .xls 格式的文件');
    }
    const maxSizeMb = Number(process.env.IMPORT_MAX_FILE_MB ?? 5);
    if (file.size > maxSizeMb * 1024 * 1024) {
      throw new BizException(ErrorCode.PARAM_INVALID, `文件大小不能超过 ${maxSizeMb}MB`);
    }

    const parsed = await this.parseAndValidate(file.path);
    const task = await this.tasks.save(
      this.tasks.create({
        taskType: ImportTaskType.EMPLOYEE,
        fileName: file.originalname.slice(0, 300),
        storageKey: `imports/${basename(file.path)}`,
        status: parsed.valid.length > 0 ? ImportTaskStatus.VALIDATED : ImportTaskStatus.FAILED,
        totalRows: parsed.totalRows,
        successRows: 0,
        failedRows: parsed.errors.length,
        errorSummary: this.buildErrorSummary(parsed),
        createdBy: operatorId,
      }),
    );

    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'IMPORT',
      targetType: 'IMPORT_TASK',
      targetId: task.id,
      after: { stage: 'VALIDATE', totalRows: parsed.totalRows, validRows: parsed.valid.length, failedRows: parsed.errors.length },
      requestId,
    });

    return {
      taskId: task.id,
      totalRows: parsed.totalRows,
      validRows: parsed.valid.length,
      failedRows: parsed.errors.length,
      errorTotal: parsed.errors.length,
      errors: parsed.errors.slice(0, 50),
    };
  }

  /** 确认导入：重新解析原始文件，逐行写入，部分失败时保留成功行并标注失败原因 */
  async confirm(taskId: string, operatorId: string, requestId: string | null) {
    const startedAt = new Date();
    const task = await this.tasks.findOne({ where: { id: taskId } });
    if (!task) {
      throw new BizException(ErrorCode.NOT_FOUND, '导入任务不存在', HttpStatus.NOT_FOUND);
    }
    if (task.taskType !== ImportTaskType.EMPLOYEE) {
      throw new BizException(ErrorCode.PARAM_INVALID, '仅支持员工导入任务');
    }
    if (task.status !== ImportTaskStatus.VALIDATED) {
      throw new BizException(ErrorCode.CONFLICT, '该任务已处理或校验未通过，不能导入', HttpStatus.CONFLICT);
    }

    const parsed = await this.parseAndValidate(resolveStorageKey(task.storageKey));
    const errors = [...parsed.errors];
    let imported = 0;

    await this.tasks.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Employee);
      for (const row of parsed.valid) {
        try {
          await repository.insert({
            employeeNo: row.employeeNo,
            name: row.name,
            phone: row.phone,
            departmentId: row.departmentId,
            position: row.position,
            remark: row.remark,
            status: 1,
            dataSource: 'IMPORT',
            syncedAt: null,
          });
          imported += 1;
        } catch (error) {
          if (isDuplicateEntry(error)) {
            errors.push({ row: row.row, reason: '工号已存在' });
            continue;
          }
          throw error;
        }
      }
    });

    const status =
      imported === 0
        ? ImportTaskStatus.FAILED
        : errors.length > 0
          ? ImportTaskStatus.PARTIAL_FAILED
          : ImportTaskStatus.SUCCESS;

    const summary = { errorTotal: errors.length, validRows: parsed.valid.length, errors: errors.slice(0, 500) };
    await this.tasks.update(task.id, {
      status,
      successRows: imported,
      failedRows: errors.length,
      errorSummary: summary,
      startedAt,
      finishedAt: new Date(),
    });

    await this.audit.record({
      operatorId,
      module: 'ORG',
      action: 'IMPORT',
      targetType: 'IMPORT_TASK',
      targetId: task.id,
      after: { stage: 'IMPORT', imported, failedRows: errors.length },
      requestId,
    });

    return {
      taskId: task.id,
      imported,
      failed: errors.length,
      status,
      errors: errors.slice(0, 50),
    };
  }

  private async parseAndValidate(filePath: string): Promise<ParsedResult> {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.readFile(filePath);
    } catch {
      throw new BizException(ErrorCode.PARAM_INVALID, 'Excel 文件解析失败，请使用导入模板重新填写');
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new BizException(ErrorCode.PARAM_INVALID, '文件中没有工作表');
    }

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const header = (matrix[0] ?? []).map((cell) => String(cell ?? '').trim());
    const missing = REQUIRED_HEADERS.filter((name) => !header.includes(name));
    if (missing.length > 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, `缺少必填列：${missing.join('、')}，请使用导入模板`);
    }
    const hasDepartmentName = header.includes('部门名称');
    const hasDepartmentCode = header.includes('部门编码');
    if (!hasDepartmentName && !hasDepartmentCode) {
      throw new BizException(ErrorCode.PARAM_INVALID, '缺少必填列：部门名称，请使用导入模板');
    }

    const column = {
      employeeNo: header.indexOf('工号'),
      name: header.indexOf('姓名'),
      phone: header.indexOf('手机号'),
      departmentName: header.indexOf('部门名称'),
      departmentCode: header.indexOf('部门编码'),
      position: header.indexOf('岗位'),
      remark: header.indexOf('备注'),
    };

    // 表头占第 1 行，数据从第 2 行开始；跳过整行为空的记录
    const dataRows = matrix
      .slice(1)
      .map((cells, index) => ({ row: index + 2, cells }))
      .filter(({ cells }) => cells.some((cell) => String(cell ?? '').trim() !== ''));

    const maxRows = Number(process.env.IMPORT_MAX_ROWS ?? 2000);
    if (dataRows.length > maxRows) {
      throw new BizException(ErrorCode.PARAM_INVALID, `单次导入不能超过 ${maxRows} 行，请拆分文件后重试`);
    }

    const codeOf = (row: { cells: unknown[] }, index: number): string =>
      index < 0 ? '' : String(row.cells[index] ?? '').trim();

    const departmentNameMap = new Map<string, Department[]>();
    const departmentCodeMap = new Map<string, Department>();
    const departments = await this.departments.find();
    for (const department of departments) {
      const list = departmentNameMap.get(department.name) ?? [];
      list.push(department);
      departmentNameMap.set(department.name, list);
      if (department.code) {
        departmentCodeMap.set(department.code, department);
      }
    }

    const employeeNos = dataRows.map((row) => codeOf(row, column.employeeNo)).filter(Boolean);
    const existing = new Set<string>();
    if (employeeNos.length > 0) {
      const found = await this.employees.find({ where: { employeeNo: In(employeeNos) }, select: ['employeeNo'] });
      for (const row of found) {
        existing.add(row.employeeNo);
      }
    }

    const valid: ValidRow[] = [];
    const errors: RowError[] = [];
    const firstSeenRow = new Map<string, number>();

    for (const row of dataRows) {
      const employeeNo = codeOf(row, column.employeeNo);
      const name = codeOf(row, column.name);
      const phone = codeOf(row, column.phone);
      const departmentName = codeOf(row, column.departmentName);
      const departmentCode = codeOf(row, column.departmentCode);
      const position = codeOf(row, column.position);
      const remark = codeOf(row, column.remark);

      if (!employeeNo) {
        errors.push({ row: row.row, reason: '工号不能为空' });
        continue;
      }
      if (employeeNo.length > 64) {
        errors.push({ row: row.row, reason: '工号长度不能超过 64 个字符' });
        continue;
      }
      const duplicatedAt = firstSeenRow.get(employeeNo);
      if (duplicatedAt) {
        errors.push({ row: row.row, reason: `工号与第 ${duplicatedAt} 行重复` });
        continue;
      }
      firstSeenRow.set(employeeNo, row.row);
      if (existing.has(employeeNo)) {
        errors.push({ row: row.row, reason: '工号已存在' });
        continue;
      }
      if (!name || name.length > 64) {
        errors.push({ row: row.row, reason: !name ? '姓名不能为空' : '姓名长度不能超过 64 个字符' });
        continue;
      }
      if (phone && !PHONE_PATTERN.test(phone)) {
        errors.push({ row: row.row, reason: '手机号格式不正确，如无手机号请留空' });
        continue;
      }
      let department: Department | undefined;
      if (departmentCode) {
        department = departmentCodeMap.get(departmentCode);
        if (!department) {
          errors.push({ row: row.row, reason: `部门编码 ${departmentCode} 不存在` });
          continue;
        }
      } else if (departmentName) {
        const matched = departmentNameMap.get(departmentName) ?? [];
        if (matched.length === 0) {
          errors.push({ row: row.row, reason: `部门名称 ${departmentName} 不存在` });
          continue;
        }
        if (matched.length > 1) {
          errors.push({ row: row.row, reason: `部门名称 ${departmentName} 存在多个同名部门，请改用部门编码` });
          continue;
        }
        department = matched[0];
      } else {
        errors.push({ row: row.row, reason: '部门名称不能为空' });
        continue;
      }
      if (department.status !== 1) {
        errors.push({ row: row.row, reason: `部门 ${department.name} 已停用` });
        continue;
      }
      if (position.length > 100) {
        errors.push({ row: row.row, reason: '岗位长度不能超过 100 个字符' });
        continue;
      }
      if (remark.length > 500) {
        errors.push({ row: row.row, reason: '备注长度不能超过 500 个字符' });
        continue;
      }

      valid.push({
        row: row.row,
        employeeNo,
        name,
        phone,
        departmentId: department.id,
        position: position || null,
        remark: remark || null,
      });
    }

    return { totalRows: dataRows.length, valid, errors };
  }

  private buildErrorSummary(parsed: ParsedResult): Record<string, unknown> {
    return {
      errorTotal: parsed.errors.length,
      validRows: parsed.valid.length,
      errors: parsed.errors.slice(0, 500),
    };
  }
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}
