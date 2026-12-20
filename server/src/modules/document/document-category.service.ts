import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { CreateDocumentCategoryDto, UpdateDocumentCategoryDto } from './dto/document.dto';
import { DocumentCategory } from './entities/document-category.entity';
import { Document } from './entities/document.entity';

/** 公文分类（DOC-01）：新增、重命名、排序与启停用 */
@Injectable()
export class DocumentCategoryService {
  constructor(
    @InjectRepository(DocumentCategory) private readonly categories: Repository<DocumentCategory>,
    @InjectRepository(Document) private readonly documents: Repository<Document>,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const rows = await this.categories.find({ order: { sortNo: 'ASC', id: 'ASC' } });
    const counts = await this.documents
      .createQueryBuilder('document')
      .select('document.categoryId', 'categoryId')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN document.status = 2 THEN 1 ELSE 0 END)', 'published')
      .groupBy('document.categoryId')
      .getRawMany<{ categoryId: string; total: string; published: string | null }>();
    const totalMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.total)]));
    const publishedMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.published ?? 0)]));

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      sortNo: row.sortNo,
      status: row.status,
      documentCount: totalMap.get(row.id) ?? 0,
      publishedCount: publishedMap.get(row.id) ?? 0,
    }));
  }

  async create(dto: CreateDocumentCategoryDto, operatorId: string, requestId: string | null) {
    const name = dto.name.trim();
    const existing = await this.categories.findOne({ where: { name } });
    if (existing) {
      throw new BizException(ErrorCode.CONFLICT, '分类名称已存在', HttpStatus.CONFLICT);
    }
    const saved = await this.categories.save(
      this.categories.create({ name, sortNo: dto.sortNo ?? 0, status: 1 }),
    );
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'CREATE',
      targetType: 'DOCUMENT_CATEGORY',
      targetId: saved.id,
      after: { name: saved.name, sortNo: saved.sortNo },
      requestId,
    });
    return { id: saved.id, name: saved.name, sortNo: saved.sortNo, status: saved.status };
  }

  async update(id: string, dto: UpdateDocumentCategoryDto, operatorId: string, requestId: string | null) {
    const category = await this.findOrFail(id);
    const before = { name: category.name, sortNo: category.sortNo };
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      const duplicated = await this.categories.findOne({ where: { name } });
      if (duplicated && duplicated.id !== category.id) {
        throw new BizException(ErrorCode.CONFLICT, '分类名称已存在', HttpStatus.CONFLICT);
      }
      category.name = name;
    }
    if (dto.sortNo !== undefined) {
      category.sortNo = dto.sortNo;
    }
    const saved = await this.categories.save(category);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'UPDATE',
      targetType: 'DOCUMENT_CATEGORY',
      targetId: saved.id,
      before,
      after: { name: saved.name, sortNo: saved.sortNo },
      requestId,
    });
    return { id: saved.id, name: saved.name, sortNo: saved.sortNo, status: saved.status };
  }

  /** 停用分类前确认没有已发布公文 */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null) {
    const category = await this.findOrFail(id);
    if (status === 0) {
      const published = await this.documents.count({ where: { categoryId: category.id, status: 2 } });
      if (published > 0) {
        throw new BizException(ErrorCode.CONFLICT, '分类下仍有已发布公文，不能停用', HttpStatus.CONFLICT);
      }
    }
    const before = { status: category.status };
    category.status = status;
    const saved = await this.categories.save(category);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'UPDATE',
      targetType: 'DOCUMENT_CATEGORY',
      targetId: saved.id,
      before,
      after: { status },
      requestId,
    });
    return { id: saved.id, status: saved.status };
  }

  /** 已关联公文的分类不能删除 */
  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const category = await this.findOrFail(id);
    const documents = await this.documents.count({ where: { categoryId: category.id } });
    if (documents > 0) {
      throw new BizException(ErrorCode.CONFLICT, '分类下已有公文，不能删除，可改为停用', HttpStatus.CONFLICT);
    }
    await this.categories.delete(category.id);
    await this.audit.record({
      operatorId,
      module: 'DOCUMENT',
      action: 'DELETE',
      targetType: 'DOCUMENT_CATEGORY',
      targetId: category.id,
      before: { name: category.name },
      requestId,
    });
  }

  async findOrFail(id: string): Promise<DocumentCategory> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) {
      throw new BizException(ErrorCode.NOT_FOUND, '公文分类不存在', HttpStatus.NOT_FOUND);
    }
    return category;
  }
}
