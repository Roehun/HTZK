import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AuditService } from './audit.service';
import { AuditOperatorType } from './entities/audit-log.entity';
import { SmsScene } from './entities/sms-verification.entity';
import { Department } from '../org/entities/department.entity';
import { Employee } from '../org/entities/employee.entity';
import { PhoneChangeLog } from '../org/entities/phone-change-log.entity';
import { AttemptStatus, ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { DocumentReadLog, DocumentReadResult } from '../document/entities/document-read-log.entity';
import { WrongQuestion, WrongQuestionStatus } from '../practice/entities/wrong-question.entity';
import { FavoriteQuestion } from '../practice/entities/favorite-question.entity';
import { SmsService } from './sms.service';

/** 员工个人中心（AUTH-05 / AUTH-06）：只读资料、个人统计与手机号自助变更 */
@Injectable()
export class EmployeeProfileService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(PhoneChangeLog) private readonly phoneLogs: Repository<PhoneChangeLog>,
    @InjectRepository(ExamAttempt) private readonly attempts: Repository<ExamAttempt>,
    @InjectRepository(DocumentReadLog) private readonly readLogs: Repository<DocumentReadLog>,
    @InjectRepository(WrongQuestion) private readonly wrongQuestions: Repository<WrongQuestion>,
    @InjectRepository(FavoriteQuestion) private readonly favorites: Repository<FavoriteQuestion>,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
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

  /** 发送变更手机号验证码：目标号码不能与当前号码一致 */
  async sendPhoneCode(employeeId: string, phone: string, ip: string | null) {
    const employee = await this.requireEmployee(employeeId);
    if (employee.phone === phone) {
      throw new BizException(ErrorCode.PARAM_INVALID, '新手机号不能与当前手机号相同');
    }
    return this.sms.send(phone, SmsScene.PHONE_CHANGE, ip);
  }

  /** 手机号变更：验证通过后更新并记录原号码脱敏值、新号码、时间与来源 */
  async changePhone(employeeId: string, phone: string, code: string, ip: string | null) {
    const employee = await this.requireEmployee(employeeId);
    if (employee.phone === phone) {
      throw new BizException(ErrorCode.PARAM_INVALID, '新手机号不能与当前手机号相同');
    }

    try {
      await this.sms.verify(phone, SmsScene.PHONE_CHANGE, code);
    } catch (error) {
      await this.phoneLogs.insert({
        employeeId: employee.id,
        oldPhoneMasked: maskPhone(employee.phone),
        newPhone: phone,
        verifyResult: 0,
        source: 'MINIAPP',
        ip,
      });
      throw error;
    }

    const oldPhone = employee.phone;
    employee.phone = phone;
    await this.employees.save(employee);
    await this.phoneLogs.insert({
      employeeId: employee.id,
      oldPhoneMasked: maskPhone(oldPhone),
      newPhone: phone,
      verifyResult: 1,
      source: 'MINIAPP',
      ip,
    });
    await this.audit.record({
      operatorId: employee.id,
      operatorType: AuditOperatorType.EMPLOYEE,
      module: 'ORG',
      action: 'UPDATE',
      targetType: 'EMPLOYEE',
      targetId: employee.id,
      before: { phone: maskPhone(oldPhone) },
      after: { phone: maskPhone(phone), source: 'MINIAPP' },
      requestId: null,
    });

    return { phone, phoneMasked: maskPhone(phone) };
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
