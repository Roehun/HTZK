import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from '../system/audit.service';
import { CreateQuestionCategoryDto, UpdateQuestionCategoryDto } from './dto/question-category.dto';
import { QuestionCategory } from './entities/question-category.entity';
import { Question } from './entities/question.entity';

export interface QuestionCategoryView {
  id: string;
  parentId: string;
  name: string;
  sortNo: number;
  status: number;
  questionCount: number;
  enabledQuestionCount: number;
}

export interface QuestionCategoryTreeNode extends QuestionCategoryView {
  children: QuestionCategoryTreeNode[];
}

@Injectable()
export class QuestionCategoryService {
  constructor(
    @InjectRepository(QuestionCategory) private readonly categories: Repository<QuestionCategory>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    private readonly audit: AuditService,
  ) {}

  /** 分类树：按排序号输出，附带题目数量便于后台维护 */
  async tree(): Promise<QuestionCategoryTreeNode[]> {
    const rows = await this.categories.find({ order: { sortNo: 'ASC', id: 'ASC' } });
    const counts = await this.questions
      .createQueryBuilder('question')
      .select('question.categoryId', 'categoryId')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN question.status = 1 THEN 1 ELSE 0 END)', 'enabled')
      .groupBy('question.categoryId')
      .getRawMany<{ categoryId: string; total: string; enabled: string | null }>();

    const totalMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.total)]));
    const enabledMap = new Map(counts.map((row) => [String(row.categoryId), Number(row.enabled ?? 0)]));

    const nodes = new Map<string, QuestionCategoryTreeNode>();
    for (const row of rows) {
      nodes.set(row.id, {
        id: row.id,
        parentId: row.parentId,
        name: row.name,
        sortNo: row.sortNo,
        status: row.status,
        questionCount: totalMap.get(row.id) ?? 0,
        enabledQuestionCount: enabledMap.get(row.id) ?? 0,
        children: [],
      });
    }

    const roots: QuestionCategoryTreeNode[] = [];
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

  async create(dto: CreateQuestionCategoryDto, operatorId: string, requestId: string | null): Promise<QuestionCategoryView> {
    const parentId = dto.parentId ?? '0';
    if (parentId !== '0') {
      await this.findOrFail(parentId);
    }
    const saved = await this.categories.save(
      this.categories.create({
        parentId,
        name: dto.name.trim(),
        sortNo: dto.sortNo ?? 0,
        status: 1,
      }),
    );
    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'CREATE',
      targetType: 'QUESTION_CATEGORY',
      targetId: saved.id,
      after: { name: saved.name, parentId: saved.parentId, sortNo: saved.sortNo },
      requestId,
    });
    return this.toView(saved, 0, 0);
  }

  async update(
    id: string,
    dto: UpdateQuestionCategoryDto,
    operatorId: string,
    requestId: string | null,
  ): Promise<QuestionCategoryView> {
    const category = await this.findOrFail(id);
    const before = { name: category.name, parentId: category.parentId, sortNo: category.sortNo };

    if (dto.parentId !== undefined && dto.parentId !== category.parentId) {
      await this.assertCanMove(category.id, dto.parentId);
      category.parentId = dto.parentId;
    }
    if (dto.name !== undefined) {
      category.name = dto.name.trim();
    }
    if (dto.sortNo !== undefined) {
      category.sortNo = dto.sortNo;
    }

    const saved = await this.categories.save(category);
    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'UPDATE',
      targetType: 'QUESTION_CATEGORY',
      targetId: saved.id,
      before,
      after: { name: saved.name, parentId: saved.parentId, sortNo: saved.sortNo },
      requestId,
    });
    const counts = await this.countQuestions(saved.id);
    return this.toView(saved, counts.total, counts.enabled);
  }

  /** 启停用：停用前检查下级分类与启用中的题目，避免出现无法挂载的题目 */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null): Promise<QuestionCategoryView> {
    const category = await this.findOrFail(id);
    if (status === 0) {
      const activeChildren = await this.categories.count({ where: { parentId: category.id, status: 1 } });
      if (activeChildren > 0) {
        throw new BizException(ErrorCode.CONFLICT, '存在启用中的下级分类，请先停用下级分类', HttpStatus.CONFLICT);
      }
      const activeQuestions = await this.questions.count({ where: { categoryId: category.id, status: 1 } });
      if (activeQuestions > 0) {
        throw new BizException(ErrorCode.CONFLICT, '分类下仍有启用中的题目，请先停用题目', HttpStatus.CONFLICT);
      }
    }
    category.status = status;
    const saved = await this.categories.save(category);
    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'UPDATE',
      targetType: 'QUESTION_CATEGORY',
      targetId: saved.id,
      before: { status: status === 1 ? 0 : 1 },
      after: { status },
      requestId,
    });
    const counts = await this.countQuestions(saved.id);
    return this.toView(saved, counts.total, counts.enabled);
  }

  /** 删除分类：已挂题目的分类不允许删除 */
  async remove(id: string, operatorId: string, requestId: string | null): Promise<void> {
    const category = await this.findOrFail(id);
    const children = await this.categories.count({ where: { parentId: category.id } });
    if (children > 0) {
      throw new BizException(ErrorCode.CONFLICT, '存在下级分类，不能删除', HttpStatus.CONFLICT);
    }
    const questions = await this.questions.count({ where: { categoryId: category.id } });
    if (questions > 0) {
      throw new BizException(ErrorCode.CONFLICT, '分类下已有题目，不能删除，可改为停用', HttpStatus.CONFLICT);
    }
    await this.categories.delete(category.id);
    await this.audit.record({
      operatorId,
      module: 'QUESTION',
      action: 'DELETE',
      targetType: 'QUESTION_CATEGORY',
      targetId: category.id,
      before: { name: category.name, parentId: category.parentId },
      requestId,
    });
  }

  async findOrFail(id: string): Promise<QuestionCategory> {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) {
      throw new BizException(ErrorCode.NOT_FOUND, '题库分类不存在', HttpStatus.NOT_FOUND);
    }
    return category;
  }

  /** 练习与筛选复用：返回该分类及全部下级分类ID */
  async collectDescendantIds(categoryId: string): Promise<string[]> {
    const rows = await this.categories.find({ select: ['id', 'parentId'] });
    const childrenMap = new Map<string, string[]>();
    for (const row of rows) {
      const list = childrenMap.get(row.parentId) ?? [];
      list.push(row.id);
      childrenMap.set(row.parentId, list);
    }
    const result: string[] = [];
    const queue = [categoryId];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      result.push(current);
      queue.push(...(childrenMap.get(current) ?? []));
    }
    return result;
  }

  private async assertCanMove(id: string, newParentId: string): Promise<void> {
    if (newParentId === id) {
      throw new BizException(ErrorCode.PARAM_INVALID, '上级分类不能是自身');
    }
    if (newParentId === '0') {
      return;
    }
    await this.findOrFail(newParentId);
    const descendants = await this.collectDescendantIds(id);
    if (descendants.includes(newParentId)) {
      throw new BizException(ErrorCode.PARAM_INVALID, '不能将分类移动到自己的下级分类');
    }
  }

  private async countQuestions(categoryId: string): Promise<{ total: number; enabled: number }> {
    const total = await this.questions.count({ where: { categoryId } });
    const enabled = await this.questions.count({ where: { categoryId, status: 1 } });
    return { total, enabled };
  }

  private toView(category: QuestionCategory, total: number, enabled: number): QuestionCategoryView {
    return {
      id: category.id,
      parentId: category.parentId,
      name: category.name,
      sortNo: category.sortNo,
      status: category.status,
      questionCount: total,
      enabledQuestionCount: enabled,
    };
  }
}
