import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { AttemptStatus, ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { DocumentReadLog, DocumentReadResult } from '../document/entities/document-read-log.entity';
import { WrongQuestion, WrongQuestionStatus } from '../practice/entities/wrong-question.entity';
import { FavoriteQuestion } from '../practice/entities/favorite-question.entity';

/** 员工个人中心（AUTH-05）：只读资料与个人统计 */
@Injectable()
export class EmployeeProfileService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(DocumentReadLog) private readonly readLogs: Repository<DocumentReadLog>,
    @InjectRepository(WrongQuestion) private readonly wrongQuestions: Repository<WrongQuestion>,
    @InjectRepository(FavoriteQuestion) private readonly favorites: Repository<FavoriteQuestion>,
  ) {}

  async profile(employeeId: string) {
    const employee = await this.requireEmployee(employeeId);
    const department = await this.departments.findOne({
      where: { id: employee.departmentId },
      select: ['id', 'name'],
    });
    return {
      id: employee.id,
      employeeNo: employee.employeeNo,
      name: employee.name,
      phone: employee.phone,
      phoneMasked: maskPhone(employee.phone),
      departmentId: employee.departmentId,
      departmentName: department?.name ?? null,
      position: employee.position,
      dataSource: employee.dataSource,
      syncedAt: employee.syncedAt,
      editableFields: [] as string[],
    };
  }

  /** 个人考试与阅读统计，用于「我的」页展示 */
  async stats(employeeId: string) {
    const attempts = await this.attempts.find({ where: { employeeId } });
    const published = attempts.filter((attempt) => attempt.status === AttemptStatus.PUBLISHED);
    const scores = published.map((attempt) => Number(attempt.totalScore ?? 0));
    const readRows = await this.readLogs
      .createQueryBuilder('log')
      .select('COUNT(DISTINCT log.documentId)', 'total')
      .where('log.employeeId = :employeeId', { employeeId })
      .andWhere('log.result = :result', { result: DocumentReadResult.SUCCESS })
      .getRawOne<{ total: string }>();
    const wrongCount = await this.wrongQuestions.count({
      where: { employeeId, status: WrongQuestionStatus.ACTIVE, mastered: 0 },
    });
    const favoriteCount = await this.favorites.count({ where: { employeeId } });

    return {
      examAttemptCount: attempts.length,
      publishedCount: published.length,
      passedCount: published.filter((attempt) => attempt.isPass === 1).length,
      averageScore: scores.length === 0 ? null : Math.round((scores.reduce((total, score) => total + score, 0) / scores.length) * 100) / 100,
      pendingGradingCount: attempts.filter(
        (attempt) => attempt.status === AttemptStatus.PENDING_GRADING || attempt.status === AttemptStatus.GRADING,
      ).length,
      readDocumentCount: Number(readRows?.total ?? 0),
      wrongQuestionCount: wrongCount,
      favoriteCount,
    };
  }

  private async requireEmployee(employeeId: string): Promise<Employee> {
    const employee = await this.employees.findOne({ where: { id: employeeId } });
    if (!employee) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '登录状态已失效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    if (employee.status !== 1) {
      throw new BizException(ErrorCode.ACCOUNT_DISABLED, '账号已停用，请联系管理员', HttpStatus.FORBIDDEN);
    }
    return employee;
  }
}

function maskPhone(phone: string): string {
  if (!phone || phone.length < 7) {
    return '';
  }
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}