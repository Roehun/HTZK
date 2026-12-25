import { unlink } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { SystemConfigService } from '../system/system-config.service';
import { DocumentAccessService } from './document-access.service';
import {
  decodeUploadName,
  DocumentStoreService,
  IMPORT_ALLOWED_EXTENSIONS,
  StoredFileInfo,
} from './document-store.service';
import { DocumentCategoryService } from './document-category.service';
import {
  CreateDocumentDto,
  DocumentGrantDto,
  ImportDocumentsDto,
  QueryDocumentDto,
  QueryReadLogDto,
  SetDocumentGrantsDto,
  UpdateDocumentDto,
} from './dto/document.dto';
import { DocumentCategory } from './entities/document-category.entity';
import { DocumentFile } from './entities/document-file.entity';
import { DocumentGrant, DocumentScopeType } from './entities/document-grant.entity';
import { DocumentReadLog } from './entities/document-read-log.entity';
import { DocumentStatus, Document } from './entities/document.entity';

export interface DocumentGrantView {
  scopeType: number;
  scopeTypeText: string;
  targetId: string;
  targetName: string | null;
  includeChildren: number;
}

export interface DocumentImportItem {
  fileName: string;
  success: boolean;
  documentId?: string;
  title?: string;
  status?: number;
  statusText?: string;
  message?: string;
}

/** 公文管理（DOC-01 ~ DOC-12）：元数据、文件、授权、发布与阅读统计 */
@Injectable()
export class DocumentService {
  constructor(
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    @InjectRepository(DocumentFile) private readonly files: Repository<DocumentFile>,
    @InjectRepository(DocumentGrant) private readonly grants: Repository<DocumentGrant>,
    @InjectRepository(DocumentReadLog) private readonly readLogs: Repository<DocumentReadLog>,
    @InjectRepository(DocumentCategory) private readonly categories: Repository<DocumentCategory>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    private readonly categoryService: DocumentCategoryService,
    private readonly access: DocumentAccessService,
    private readonly store: DocumentStoreService,
    private readonly systemConfig: SystemConfigService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryDocumentDto) {
    const qb = this.documents.createQueryBuilder('document');
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere(
        '(document.title LIKE :keyword OR document.docNo LIKE :keyword OR document.keywords LIKE :keyword)',
        { keyword: `%${keyword}%` },
      );
    }
    if (query.categoryId) {
      qb.andWhere('document.categoryId = :categoryId', { categoryId: query.categoryId });
    }
    if (query.status !== undefined) {
      qb.andWhere('document.status = :status', { status: query.status });
    }
    qb.orderBy('document.isTop', 'DESC')
      .addOrderBy('document.createdAt', 'DESC')
      .addOrderBy('document.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const categoryNames = await this.loadCategoryNames(rows.map((row) => row.categoryId));
    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        docNo: row.docNo,
        categoryId: row.categoryId,
        categoryName: categoryNames.get(row.categoryId) ?? null,
        issuer: row.issuer,
        publishDate: row.publishDate,
        status: row.status,
        statusText: this.statusText(row.status),
        publishAt: row.publishAt,
        expireAt: row.expireAt,
        allowDownload: row.allowDownload,
        isTop: row.isTop,
        readCount: row.readCount,
        hasFile: Boolean(row.currentFileId),
        createdAt: row.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async detail(id: string) {
    const document = await this.findOrFail(id);
    const [files, grants, category] = await Promise.all([
      this.files.find({ where: { documentId: id }, order: { version: 'DESC' } }),
      this.grants.find({ where: { documentId: id } }),
      this.categories.findOne({ where: { id: document.categoryId } }),
    ]);

    return {
      id: document.id,
      categoryId: document.categoryId,
      categoryName: category?.name ?? null,
      title: document.title,
      docNo: document.docNo,
      issuer: document.issuer,
      publishDate: document.publishDate,
      keywords: document.keywords,
      summary: document.summary,
      status: document.status,
      statusText: this.statusText(document.status),
      publishAt: document.publishAt,
      expireAt: document.expireAt,
      allowDownload: document.allowDownload,
      isTop: document.isTop,
      readCount: document.readCount,
      currentFileId: document.currentFileId,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      files: files.map((file) => ({
        id: file.id,
        version: file.version,
        originalName: file.originalName,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
        checksum: file.checksum,
        isCurrent: file.isCurrent,
        createdAt: file.createdAt,
      })),
      grants: await this.toGrantViews(grants),
    };
  }

  async create(dto: CreateDocumentDto, operatorId: string, requestId: string | null) {
    const category = await this.categoryService.findOrFail(dto.categoryId);
    if (category.status !== 1) {
      throw new BizException(ErrorCode.CONFLICT, '分类已停用，不能新建公文', HttpStatus.CONFLICT);
    }
    this.assertTimeWindow(dto.publishAt ?? null, dto.expireAt ?? null);
    const defaultDownload = await this.systemConfig.getNumber('document_allow_download_default', 0);

    const saved = await this.documents.save(
      this.documents.create({
        categoryId: category.id,
        title: dto.title.trim(),
        docNo: dto.docNo?.trim() || null,
        issuer: dto.issuer?.trim() || null,
        publishDate: dto.publishDate ?? null,
        keywords: dto.keywords?.trim() || null,
        summary: dto.summary?.trim() || null,
        currentFileId: null,
        status: DocumentStatus.DRAFT,
        publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        expireAt: dto.expireAt ? new Date(dto.expireAt) : null,
        allowDownload: dto.allowDownload ?? defaultDownload,
        isTop: dto.isTop ?? 0,
        readCount: 0,
        createdBy: operatorId,
        publishedBy: null,
      }),
    );

    if (dto.grants && dto.grants.length > 0) {
      await this.replaceGrants(saved.id, dto.grants);
    }

    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'CREATE',
      targetType: 'DOCUMENT',
      targetId: saved.id,
      after: { title: saved.title, categoryId: saved.categoryId, status: saved.status },
      requestId,
    });
    return this.detail(saved.id);
  }

  async update(id: string, dto: UpdateDocumentDto, operatorId: string, requestId: string | null) {
    const document = await this.findOrFail(id);
    if (document.status === DocumentStatus.PUBLISHED) {
      const onlyTop = Object.keys(dto).every((key) => key === 'isTop' || key === 'expireAt');
      if (!onlyTop) {
        throw new BizException(
          ErrorCode.CONFLICT,
          '已发布公文只能调整置顶与失效时间，修改内容请先下架',
          HttpStatus.CONFLICT,
        );
      }
    }
    const before = {
      title: document.title,
      categoryId: document.categoryId,
      status: document.status,
      expireAt: document.expireAt,
    };

    if (dto.categoryId !== undefined && dto.categoryId !== document.categoryId) {
      const category = await this.categoryService.findOrFail(dto.categoryId);
      if (category.status !== 1) {
        throw new BizException(ErrorCode.CONFLICT, '分类已停用，不能移动公文', HttpStatus.CONFLICT);
      }
      document.categoryId = category.id;
    }
    if (dto.title !== undefined) {
      document.title = dto.title.trim();
    }
    if (dto.docNo !== undefined) {
      document.docNo = dto.docNo.trim() || null;
    }
    if (dto.issuer !== undefined) {
      document.issuer = dto.issuer.trim() || null;
    }
    if (dto.publishDate !== undefined) {
      document.publishDate = dto.publishDate || null;
    }
    if (dto.keywords !== undefined) {
      document.keywords = dto.keywords.trim() || null;
    }
    if (dto.summary !== undefined) {
      document.summary = dto.summary.trim() || null;
    }
    if (dto.allowDownload !== undefined) {
      document.allowDownload = dto.allowDownload;
    }
    if (dto.isTop !== undefined) {
      document.isTop = dto.isTop;
    }
    if (dto.expireAt !== undefined) {
      this.assertTimeWindow(null, dto.expireAt || null);
      document.expireAt = dto.expireAt ? new Date(dto.expireAt) : null;
    }

    const saved = await this.documents.save(document);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'UPDATE',
      targetType: 'DOCUMENT',
      targetId: saved.id,
      before,
      after: { title: saved.title, categoryId: saved.categoryId, status: saved.status },
      requestId,
    });
    return this.detail(saved.id);
  }

  /** 上传或替换文件：版本号递增，旧版本保留但不再对外提供 */
  async uploadFile(id: string, file: Express.Multer.File | undefined, operatorId: string, requestId: string | null) {
    const document = await this.findOrFail(id);
    const info: StoredFileInfo = await this.store.validateAndDescribe(file);
    const latest = await this.files.findOne({ where: { documentId: id }, order: { version: 'DESC' } });
    const version = (latest?.version ?? 0) + 1;

    const saved = await this.files.manager.transaction(async (manager) => {
      await manager.getRepository(DocumentFile).update({ documentId: id }, { isCurrent: 0 });
      const fileRow = await manager.getRepository(DocumentFile).save(
        manager.getRepository(DocumentFile).create({
          documentId: id,
          version,
          storageKey: info.storageKey,
          originalName: info.originalName,
          mimeType: info.mimeType,
          fileSize: info.fileSize,
          checksum: info.checksum,
          pageCount: null,
          isCurrent: 1,
          uploadedBy: operatorId,
        }),
      );
      await manager.getRepository(Document).update(id, { currentFileId: fileRow.id });
      return fileRow;
    });

    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'UPDATE',
      targetType: 'DOCUMENT_FILE',
      targetId: saved.id,
      after: {
        documentId: id,
        version,
        originalName: info.originalName,
        fileSize: info.fileSize,
        // 替换已发布文件属于高风险操作，快照打印原状态便于追溯
        documentStatusBeforeUpload: document.status,
      },
      requestId,
    });

    return { fileId: saved.id, version: saved.version, originalName: saved.originalName, mimeType: saved.mimeType };
  }

  /**
   * 批量导入 Word/PDF：每个文件生成一篇公文（标题取文件名去扩展名），
   * 可选立即发布与指定可见部门；单个文件失败不影响其他文件，失败时清理临时文件。
   */
  async importFiles(
    files: Express.Multer.File[] | undefined,
    dto: ImportDocumentsDto,
    operatorId: string,
    requestId: string | null,
  ) {
    const uploaded = files ?? [];
    if (uploaded.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '请选择要导入的公文文件');
    }

    const publish = dto.publish ?? 1;
    let categoryId: string;
    let scopeType: number;
    let targetId = '0';
    let includeChildren = 1;
    let allowDownload: number;

    try {
      const category = await this.categoryService.findOrFail(dto.categoryId);
      if (category.status !== 1) {
        throw new BizException(ErrorCode.CONFLICT, '分类已停用，不能导入公文', HttpStatus.CONFLICT);
      }
      categoryId = category.id;
      scopeType = dto.scopeType ?? DocumentScopeType.ALL;
      if (scopeType === DocumentScopeType.DEPARTMENT) {
        if (!dto.targetId) {
          throw new BizException(ErrorCode.PARAM_INVALID, '选择指定部门时必须指定部门');
        }
        const department = await this.departments.findOne({ where: { id: dto.targetId } });
        if (!department) {
          throw new BizException(ErrorCode.PARAM_INVALID, '可见范围的部门不存在');
        }
        targetId = String(department.id);
        includeChildren = dto.includeChildren ?? 1;
      } else if (scopeType === DocumentScopeType.ALL) {
        targetId = '0';
        includeChildren = 1;
      } else {
        throw new BizException(ErrorCode.PARAM_INVALID, '导入可见范围不合法');
      }
      allowDownload = dto.allowDownload ?? (await this.systemConfig.getNumber('document_allow_download_default', 0));
    } catch (err) {
      await this.cleanupUploadedFiles(uploaded);
      throw err;
    }

    const now = new Date();
    const items: DocumentImportItem[] = [];
    const imported: Array<{ documentId: string; title: string; fileName: string }> = [];

    for (const file of uploaded) {
      const fileName = decodeUploadName(file.originalname) || file.originalname || '未命名文件';
      try {
        const info = await this.store.validateAndDescribe(file, IMPORT_ALLOWED_EXTENSIONS);
        const plainName = info.originalName.split(/[\\/]/).pop() || info.originalName;
        const baseName = basename(plainName, extname(plainName)).trim();
        const title = (baseName || plainName || '未命名公文').slice(0, 300);
        const status = publish === 1 ? DocumentStatus.PUBLISHED : DocumentStatus.DRAFT;

        const documentId = await this.files.manager.transaction(async (manager) => {
          const docRepo = manager.getRepository(Document);
          const saved = await docRepo.save(
            docRepo.create({
              categoryId,
              title,
              docNo: null,
              issuer: null,
              publishDate: null,
              keywords: null,
              summary: null,
              currentFileId: null,
              status,
              publishAt: publish === 1 ? now : null,
              expireAt: null,
              allowDownload,
              isTop: 0,
              readCount: 0,
              createdBy: operatorId,
              publishedBy: publish === 1 ? operatorId : null,
            }),
          );
          const fileRepo = manager.getRepository(DocumentFile);
          const fileRow = await fileRepo.save(
            fileRepo.create({
              documentId: saved.id,
              version: 1,
              storageKey: info.storageKey,
              originalName: info.originalName,
              mimeType: info.mimeType,
              fileSize: info.fileSize,
              checksum: info.checksum,
              pageCount: null,
              isCurrent: 1,
              uploadedBy: operatorId,
            }),
          );
          await docRepo.update(saved.id, { currentFileId: fileRow.id });
          await manager.getRepository(DocumentGrant).insert({
            documentId: saved.id,
            scopeType,
            targetId,
            includeChildren,
          });
          return saved.id;
        });

        items.push({
          fileName,
          success: true,
          documentId,
          title,
          status,
          statusText: this.statusText(status),
        });
        imported.push({ documentId, title, fileName });
      } catch (err) {
        await this.cleanupUploadedFiles([file]);
        items.push({
          fileName,
          success: false,
          message: err instanceof Error ? err.message : '导入失败，请稍后重试',
        });
      }
    }

    const successCount = imported.length;
    const failedCount = uploaded.length - successCount;
    if (successCount > 0) {
      await this.audit.record({
        operatorId,
        module: 'DOCUMENT',
        action: 'IMPORT',
        targetType: 'DOCUMENT',
        targetId: successCount === 1 ? imported[0].documentId : null,
        after: {
          categoryId,
          publish,
          allowDownload,
          scopeType,
          targetId,
          includeChildren,
          total: uploaded.length,
          successCount,
          failedCount,
          documents: imported,
          failures: items
            .filter((item) => !item.success)
            .map((item) => ({ fileName: item.fileName, message: item.message })),
        },
        requestId,
      });
    }

    return { total: uploaded.length, successCount, failedCount, items };
  }

  async setGrants(id: string, dto: SetDocumentGrantsDto, operatorId: string, requestId: string | null) {
    const document = await this.findOrFail(id);
    const before = (await this.grants.find({ where: { documentId: id } })).map((row) => `${row.scopeType}-${row.targetId}`);
    await this.replaceGrants(id, dto.grants);
    const after = (await this.grants.find({ where: { documentId: id } })).map((row) => `${row.scopeType}-${row.targetId}`);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'GRANT',
      targetType: 'DOCUMENT',
      targetId: document.id,
      before: { grants: before },
      after: { grants: after },
      requestId,
    });
    return this.detail(id);
  }

  /** 发布：必须有文件与可见范围，支持定时发布与失效时间（DOC-05） */
  async publish(id: string, publishAt: string | undefined, expireAt: string | undefined, operatorId: string, requestId: string | null) {
    const document = await this.findOrFail(id);
    if (!document.currentFileId) {
      throw new BizException(ErrorCode.PARAM_INVALID, '发布前请先上传公文文件');
    }
    const grantCount = await this.grants.count({ where: { documentId: id } });
    if (grantCount === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '发布前请先配置可见范围');
    }
    const nextPublishAt = publishAt ? new Date(publishAt) : new Date();
    const nextExpireAt = expireAt ? new Date(expireAt) : document.expireAt;
    this.assertTimeWindow(nextPublishAt.toISOString(), nextExpireAt ? nextExpireAt.toISOString() : null);

    const before = { status: document.status, publishAt: document.publishAt, expireAt: document.expireAt };
    document.status = DocumentStatus.PUBLISHED;
    document.publishAt = nextPublishAt;
    document.expireAt = nextExpireAt;
    document.publishedBy = operatorId;
    const saved = await this.documents.save(document);

    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'PUBLISH',
      targetType: 'DOCUMENT',
      targetId: saved.id,
      before,
      after: { status: saved.status, publishAt: saved.publishAt, expireAt: saved.expireAt },
      requestId,
    });
    return this.detail(saved.id);
  }

  async unpublish(id: string, operatorId: string, requestId: string | null) {
    const document = await this.findOrFail(id);
    if (document.status !== DocumentStatus.PUBLISHED) {
      throw new BizException(ErrorCode.CONFLICT, '仅已发布公文可以下架', HttpStatus.CONFLICT);
    }
    const before = { status: document.status };
    document.status = DocumentStatus.UNPUBLISHED;
    const saved = await this.documents.save(document);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'UNPUBLISH',
      targetType: 'DOCUMENT',
      targetId: saved.id,
      before,
      after: { status: saved.status },
      requestId,
    });
    return this.detail(saved.id);
  }

  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const document = await this.findOrFail(id);
    if (document.status === DocumentStatus.PUBLISHED) {
      throw new BizException(ErrorCode.CONFLICT, '已发布公文不能删除，请先下架', HttpStatus.CONFLICT);
    }
    const readCount = await this.readLogs.count({ where: { documentId: id } });
    if (readCount > 0) {
      throw new BizException(ErrorCode.CONFLICT, '公文已有阅读记录，不能删除，请改为下架', HttpStatus.CONFLICT);
    }
    await this.documents.manager.transaction(async (manager) => {
      await manager.getRepository(DocumentGrant).delete({ documentId: id });
      await manager.getRepository(DocumentFile).delete({ documentId: id });
      await manager.getRepository(Document).delete(id);
    });
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'DELETE',
      targetType: 'DOCUMENT',
      targetId: id,
      before: { title: document.title },
      requestId,
    });
  }

  /** 阅读统计：授权人数、去重阅读人数、累计打开次数与阅读明细（DOC-12） */
  async readStatistics(id: string, query: QueryReadLogDto) {
    const document = await this.findOrFail(id);
    const authorizedIds = await this.access.authorizedEmployeeIds(id);
    const logs = await this.readLogs.find({ where: { documentId: id }, order: { openedAt: 'DESC' } });
    const readers = [...new Set(logs.map((log) => log.employeeId))];

    const qb = this.readLogs.createQueryBuilder('log')
      .where('log.documentId = :documentId', { documentId: id })
      .orderBy('log.openedAt', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);
    const [rows, total] = await qb.getManyAndCount();

    const employeeIds = [...new Set(rows.map((row) => row.employeeId))];
    const employees = employeeIds.length > 0
      ? await this.employees.find({ where: { id: In(employeeIds) } })
      : [];
    const departments = await this.departments.find({ select: ['id', 'name'] });
    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));
    const departmentMap = new Map(departments.map((department) => [department.id, department.name]));

    return {
      documentId: document.id,
      title: document.title,
      authorizedCount: authorizedIds.length,
      readEmployeeCount: readers.length,
      unreadEmployeeCount: Math.max(authorizedIds.length - readers.length, 0),
      totalOpenCount: logs.length,
      details: {
        items: rows.map((row) => {
          const employee = employeeMap.get(row.employeeId);
          return {
            id: row.id,
            employeeId: row.employeeId,
            employeeNo: employee?.employeeNo ?? '',
            employeeName: employee?.name ?? '',
            departmentName: employee ? departmentMap.get(employee.departmentId) ?? null : null,
            result: row.result,
            openedAt: row.openedAt,
            durationSeconds: row.durationSeconds,
            clientInfo: row.clientInfo,
          };
        }),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  }

  /** 可见范围选择器：部门列表与在职员工检索，供 DOC_ADMIN 配置 grants 使用 */
  async grantOptions(keyword?: string) {
    const departments = await this.departments.find({ order: { sortNo: 'ASC', id: 'ASC' } });
    const qb = this.employees.createQueryBuilder('employee').where('employee.status = :status', { status: 1 });
    const kw = keyword?.trim();
    if (kw) {
      qb.andWhere('(employee.name LIKE :kw OR employee.employeeNo LIKE :kw OR employee.phone LIKE :kw)', {
        kw: `%${kw}%`,
      });
    }
    const employees = await qb.orderBy('employee.id', 'ASC').take(50).getMany();
    return {
      departments: departments.map((dept) => ({
        id: dept.id,
        parentId: dept.parentId ?? null,
        name: dept.name,
        status: dept.status,
      })),
      employees: employees.map((emp) => ({
        id: emp.id,
        employeeNo: emp.employeeNo,
        name: emp.name,
        departmentId: emp.departmentId ?? null,
      })),
    };
  }

  async findOrFail(id: string): Promise<Document> {
    const document = await this.documents.findOne({ where: { id } });
    if (!document) {
      throw new BizException(ErrorCode.NOT_FOUND, '公文不存在', HttpStatus.NOT_FOUND);
    }
    return document;
  }

  private async replaceGrants(documentId: string, grants: DocumentGrantDto[]): Promise<void> {
    const rows: Array<{ scopeType: number; targetId: string; includeChildren: number }> = [];
    const seen = new Set<string>();

    for (const grant of grants) {
      let targetId = grant.targetId ?? '0';
      if (grant.scopeType === DocumentScopeType.ALL) {
        targetId = '0';
      } else if (grant.scopeType === DocumentScopeType.DEPARTMENT) {
        const department = await this.departments.findOne({ where: { id: targetId } });
        if (!department) {
          throw new BizException(ErrorCode.PARAM_INVALID, '可见范围的部门不存在');
        }
      } else if (grant.scopeType === DocumentScopeType.EMPLOYEE) {
        const employee = await this.employees.findOne({ where: { id: targetId } });
        if (!employee) {
          throw new BizException(ErrorCode.PARAM_INVALID, '可见范围的员工不存在');
        }
      } else {
        throw new BizException(ErrorCode.PARAM_INVALID, '可见范围类型不合法');
      }

      const key = `${grant.scopeType}-${targetId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      rows.push({ scopeType: grant.scopeType, targetId, includeChildren: grant.includeChildren ?? 1 });
    }

    if (rows.some((row) => row.scopeType === DocumentScopeType.ALL)) {
      await this.grants.delete({ documentId });
      await this.grants.insert({ documentId, scopeType: DocumentScopeType.ALL, targetId: '0', includeChildren: 1 });
      return;
    }

    await this.grants.manager.transaction(async (manager) => {
      await manager.getRepository(DocumentGrant).delete({ documentId });
      if (rows.length > 0) {
        await manager.getRepository(DocumentGrant).insert(rows.map((row) => ({ ...row, documentId })));
      }
    });
  }

  private async toGrantViews(rows: DocumentGrant[]): Promise<DocumentGrantView[]> {
    if (rows.length === 0) {
      return [];
    }
    const departmentIds = rows.filter((row) => row.scopeType === DocumentScopeType.DEPARTMENT).map((row) => String(row.targetId));
    const employeeIds = rows.filter((row) => row.scopeType === DocumentScopeType.EMPLOYEE).map((row) => String(row.targetId));
    const [departments, employees] = await Promise.all([
      departmentIds.length > 0
        ? this.departments.find({ where: { id: In(departmentIds) }, select: ['id', 'name'] })
        : Promise.resolve([]),
      employeeIds.length > 0
        ? this.employees.find({ where: { id: In(employeeIds) }, select: ['id', 'name'] })
        : Promise.resolve([]),
    ]);
    const departmentMap = new Map(departments.map((row) => [row.id, row.name]));
    const employeeMap = new Map(employees.map((row) => [row.id, row.name]));

    return rows.map((row) => ({
      scopeType: row.scopeType,
      scopeTypeText:
        row.scopeType === DocumentScopeType.ALL
          ? '全体员工'
          : row.scopeType === DocumentScopeType.DEPARTMENT
            ? '指定部门'
            : '指定员工',
      targetId: String(row.targetId),
      targetName:
        row.scopeType === DocumentScopeType.ALL
          ? '全体员工'
          : row.scopeType === DocumentScopeType.DEPARTMENT
            ? departmentMap.get(String(row.targetId)) ?? null
            : employeeMap.get(String(row.targetId)) ?? null,
      includeChildren: row.includeChildren,
    }));
  }

  private async loadCategoryNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.categories.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  private async cleanupUploadedFiles(files: Express.Multer.File[]): Promise<void> {
    await Promise.all(
      files.map(async (file) => {
        if (!file?.path) {
          return;
        }
        try {
          await unlink(file.path);
        } catch {
          // 临时文件清理失败不影响导入结果
        }
      }),
    );
  }

  private assertTimeWindow(publishAt: string | null, expireAt: string | null): void {
    if (!expireAt) {
      return;
    }
    const expire = new Date(expireAt);
    if (Number.isNaN(expire.getTime())) {
      throw new BizException(ErrorCode.PARAM_INVALID, '失效时间格式不正确');
    }
    if (publishAt) {
      const publish = new Date(publishAt);
      if (Number.isNaN(publish.getTime())) {
        throw new BizException(ErrorCode.PARAM_INVALID, '发布时间格式不正确');
      }
      if (expire.getTime() <= publish.getTime()) {
        throw new BizException(ErrorCode.PARAM_INVALID, '失效时间必须晚于发布时间');
      }
    }
  }

  private statusText(status: DocumentStatus): string {
    switch (status) {
      case DocumentStatus.PUBLISHED:
        return '已发布';
      case DocumentStatus.UNPUBLISHED:
        return '已下架';
      case DocumentStatus.EXPIRED:
        return '已失效';
      default:
        return '草稿';
    }
  }
}
