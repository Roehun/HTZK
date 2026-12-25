import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { TokenType } from '../auth/auth.constants';
import { TokenService } from '../auth/token.service';
import { Employee } from '../org/entities/employee.entity';
import { DocumentAccessService } from './document-access.service';
import { DocumentStoreService } from './document-store.service';
import { DocumentReadLogDto, QueryEmployeeDocumentDto } from './dto/document.dto';
import { DocumentCategory } from './entities/document-category.entity';
import { DocumentFile } from './entities/document-file.entity';
import { DocumentReadLog, DocumentReadResult } from './entities/document-read-log.entity';
import { DocumentStatus, Document } from './entities/document.entity';
import { FavoriteDocument } from './entities/favorite-document.entity';

/** 员工端公文（DOC-06 ~ DOC-11）：列表、搜索、详情、预览凭证与阅读记录 */
@Injectable()
export class EmployeeDocumentService {
  constructor(
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    @InjectRepository(DocumentFile) private readonly files: Repository<DocumentFile>,
    @InjectRepository(DocumentCategory) private readonly categories: Repository<DocumentCategory>,
    @InjectRepository(DocumentReadLog) private readonly readLogs: Repository<DocumentReadLog>,
    @InjectRepository(FavoriteDocument) private readonly favorites: Repository<FavoriteDocument>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly access: DocumentAccessService,
    private readonly store: DocumentStoreService,
    private readonly tokens: TokenService,
  ) {}

  async categoryList(employeeId: string) {
    const ids = await this.visibleIds(employeeId);
    const rows = await this.categories.find({ where: { status: 1 }, order: { sortNo: 'ASC', id: 'ASC' } });
    if (ids.length === 0) {
      return rows.map((row) => ({ id: row.id, name: row.name, documentCount: 0 }));
    }
    const counts = await this.documents
      .createQueryBuilder('document')
      .select('document.categoryId', 'categoryId')
      .addSelect('COUNT(*)', 'total')
      .where('document.id IN (:...ids)', { ids })
      .andWhere('document.status = :status', { status: DocumentStatus.PUBLISHED })
      .groupBy('document.categoryId')
      .getRawMany<{ categoryId: string; total: string }>();
    const countMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.total)]));
    return rows.map((row) => ({ id: row.id, name: row.name, documentCount: countMap.get(row.id) ?? 0 }));
  }

  async list(employeeId: string, query: QueryEmployeeDocumentDto) {
    const ids = await this.visibleIds(employeeId);
    const empty = { items: [], total: 0, page: query.page, pageSize: query.pageSize };
    if (ids.length === 0) {
      return empty;
    }

    const now = new Date();
    const qb = this.documents.createQueryBuilder('document')
      .where('document.id IN (:...ids)', { ids })
      .andWhere('document.status = :status', { status: DocumentStatus.PUBLISHED })
      .andWhere('document.publishAt <= :now', { now })
      .andWhere('(document.expireAt IS NULL OR document.expireAt > :now)', { now });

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
    if (query.startDate) {
      qb.andWhere('document.publishAt >= :startDate', { startDate: new Date(query.startDate) });
    }
    if (query.endDate) {
      qb.andWhere('document.publishAt <= :endDate', { endDate: new Date(query.endDate) });
    }

    if (query.readStatus !== undefined) {
      const readIds = await this.readDocumentIds(employeeId);
      if (query.readStatus === 1) {
        if (readIds.length === 0) {
          return empty;
        }
        qb.andWhere('document.id IN (:...readIds)', { readIds });
      } else if (readIds.length > 0) {
        qb.andWhere('document.id NOT IN (:...readIds)', { readIds });
      }
    }

    if (query.favorited === 1) {
      const favoriteRows = await this.favorites.find({ where: { employeeId }, order: { createdAt: 'DESC' } });
      const favoriteDocumentIds = favoriteRows.map((row) => String(row.documentId));
      if (favoriteDocumentIds.length === 0) {
        return empty;
      }
      qb.andWhere('document.id IN (:...favoriteDocumentIds)', { favoriteDocumentIds });
    }

    qb.orderBy('document.isTop', 'DESC')
      .addOrderBy('document.publishAt', 'DESC')
      .addOrderBy('document.id', 'DESC');
    qb.skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const readIds = new Set(await this.readDocumentIds(employeeId));
    const favoriteIds = new Set(await this.favoriteDocumentIds(employeeId));
    const categoryNames = await this.loadCategoryNames(rows.map((row) => row.categoryId));

    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        docNo: row.docNo,
        issuer: row.issuer,
        publishDate: row.publishDate,
        categoryId: row.categoryId,
        categoryName: categoryNames.get(row.categoryId) ?? null,
        summary: row.summary,
        isTop: row.isTop,
        allowDownload: row.allowDownload,
        publishAt: row.publishAt,
        read: readIds.has(String(row.id)),
        favorited: favoriteIds.has(String(row.id)),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async detail(documentId: string, employeeId: string) {
    const employee = await this.requireEmployee(employeeId);
    const document = await this.documents.findOne({ where: { id: documentId } });
    if (!document || !(await this.isVisible(document, employee))) {
      // 无权限时不泄露公文是否存在与文件信息（DOC-08）
      throw new BizException(ErrorCode.NOT_FOUND, '公文不存在或你暂无查看权限', HttpStatus.NOT_FOUND);
    }
    const file = document.currentFileId ? await this.files.findOne({ where: { id: document.currentFileId } }) : null;
    const category = await this.categories.findOne({ where: { id: document.categoryId } });

    return {
      id: document.id,
      title: document.title,
      docNo: document.docNo,
      issuer: document.issuer,
      publishDate: document.publishDate,
      keywords: document.keywords,
      summary: document.summary,
      categoryId: document.categoryId,
      categoryName: category?.name ?? null,
      publishAt: document.publishAt,
      expireAt: document.expireAt,
      allowDownload: document.allowDownload,
      favorited: Boolean(await this.favorites.findOne({ where: { employeeId, documentId: document.id } })),
      file: file
        ? { fileName: file.originalName, mimeType: file.mimeType, fileSize: file.fileSize }
        : null,
      canPreview: Boolean(file),
    };
  }

  async addFavorite(documentId: string, employeeId: string) {
    const employee = await this.requireEmployee(employeeId);
    const document = await this.documents.findOne({ where: { id: documentId } });
    if (!document || !(await this.isVisible(document, employee))) {
      throw new BizException(ErrorCode.NOT_FOUND, '公文不存在或你暂无查看权限', HttpStatus.NOT_FOUND);
    }
    const existing = await this.favorites.findOne({ where: { employeeId, documentId: document.id } });
    if (!existing) {
      await this.favorites.insert({ employeeId, documentId: document.id });
    }
    return { documentId: document.id, favorited: true };
  }

  async removeFavorite(documentId: string, employeeId: string) {
    await this.favorites.delete({ employeeId, documentId });
    return { documentId, favorited: false };
  }

  /** 预览凭证：短时效且绑定员工与文件，不暴露真实存储路径（DOC-09） */
  async previewTicket(documentId: string, employeeId: string, forDownload = false) {
    const employee = await this.requireEmployee(employeeId);
    const document = await this.documents.findOne({ where: { id: documentId } });
    if (!document || !(await this.isVisible(document, employee))) {
      throw new BizException(ErrorCode.NOT_FOUND, '公文不存在或你暂无查看权限', HttpStatus.NOT_FOUND);
    }
    if (!document.currentFileId) {
      throw new BizException(ErrorCode.CONFLICT, '公文文件尚未上传，请联系管理员', HttpStatus.CONFLICT);
    }
    if (forDownload && document.allowDownload !== 1) {
      throw new BizException(ErrorCode.FORBIDDEN, '该公文仅支持在线预览，不允许下载', HttpStatus.FORBIDDEN);
    }
    const file = await this.files.findOne({ where: { id: document.currentFileId } });
    if (!file) {
      throw new BizException(ErrorCode.CONFLICT, '公文文件不存在，请联系管理员', HttpStatus.CONFLICT);
    }

    const ticket = await this.tokens.signFile(file.id, document.id, employee.id);
    return {
      token: ticket.token,
      expiresIn: ticket.expiresIn,
      fileName: file.originalName,
      mimeType: file.mimeType,
      fileSize: file.fileSize,
      allowDownload: document.allowDownload === 1,
      url: `/api/files/documents/${ticket.token}`,
    };
  }

  /** 记录打开结果：成功与失败都留痕，便于排查预览问题（DOC-11） */
  async logRead(documentId: string, dto: DocumentReadLogDto, employeeId: string, ip: string | null) {
    const employee = await this.requireEmployee(employeeId);
    const document = await this.documents.findOne({ where: { id: documentId } });
    if (!document || !(await this.isVisible(document, employee))) {
      throw new BizException(ErrorCode.NOT_FOUND, '公文不存在或你暂无查看权限', HttpStatus.NOT_FOUND);
    }
    const fileId = dto.documentFileId ?? document.currentFileId;
    await this.readLogs.insert({
      documentId: document.id,
      documentFileId: fileId,
      employeeId: employee.id,
      result: dto.result === 1 ? DocumentReadResult.SUCCESS : DocumentReadResult.FAILED,
      durationSeconds: dto.durationSeconds ?? null,
      clientInfo: dto.clientInfo?.slice(0, 200) ?? null,
    });
    if (dto.result === 1) {
      await this.documents.increment({ id: document.id }, 'readCount', 1);
    }
    return { recorded: true };
  }

  /** 文件流入口：校验短时效凭证并再次确认公文仍在有效期内 */
  async resolveFileByToken(token: string) {
    let payload: { sub: string; oid?: string; typ: TokenType };
    try {
      payload = await this.tokens.verifyRaw(token, TokenType.FILE);
    } catch {
      throw new BizException(ErrorCode.TOKEN_INVALID, '文件访问凭证已失效，请重新打开公文', HttpStatus.UNAUTHORIZED);
    }
    const file = await this.files.findOne({ where: { id: payload.sub } });
    if (!file || !payload.oid || String(file.documentId) !== String(payload.oid)) {
      throw new BizException(ErrorCode.NOT_FOUND, '文件不存在', HttpStatus.NOT_FOUND);
    }
    const document = await this.documents.findOne({ where: { id: file.documentId } });
    if (!document || document.status !== DocumentStatus.PUBLISHED || !this.inValidWindow(document)) {
      throw new BizException(ErrorCode.FORBIDDEN, '公文已下架或已失效，无法继续查看', HttpStatus.FORBIDDEN);
    }
    return { file, path: this.store.resolvePath(file.storageKey), documentId: document.id };
  }

  private async visibleIds(employeeId: string): Promise<string[]> {
    const employee = await this.requireEmployee(employeeId);
    return this.access.visibleDocumentIds(employee);
  }

  private async isVisible(document: Document, employee: Employee): Promise<boolean> {
    if (document.status !== DocumentStatus.PUBLISHED || !this.inValidWindow(document)) {
      return false;
    }
    return this.access.canAccess(document, employee);
  }

  private inValidWindow(document: Document): boolean {
    const now = Date.now();
    if (document.publishAt && document.publishAt.getTime() > now) {
      return false;
    }
    if (document.expireAt && document.expireAt.getTime() <= now) {
      return false;
    }
    return true;
  }

  private async readDocumentIds(employeeId: string): Promise<string[]> {
    const rows = await this.readLogs
      .createQueryBuilder('log')
      .select('DISTINCT log.documentId', 'documentId')
      .where('log.employeeId = :employeeId', { employeeId })
      .andWhere('log.result = :result', { result: DocumentReadResult.SUCCESS })
      .getRawMany<{ documentId: string }>();
    return rows.map((row) => String(row.documentId));
  }

  private async favoriteDocumentIds(employeeId: string): Promise<string[]> {
    const rows = await this.favorites.find({ where: { employeeId }, select: ['documentId'] });
    return rows.map((row) => String(row.documentId));
  }

  private async requireEmployee(employeeId: string): Promise<Employee> {
    const employee = await this.employees.findOne({ where: { id: employeeId } });
    if (!employee) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    return employee;
  }

  private async loadCategoryNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map();
    }
    const rows = await this.categories.find({ where: { id: In(unique) }, select: ['id', 'name'] });
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}
