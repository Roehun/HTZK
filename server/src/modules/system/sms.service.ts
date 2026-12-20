import { createHash, randomInt } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { SmsScene, SmsVerification } from './entities/sms-verification.entity';

const CODE_TTL_SECONDS = 300;
const RESEND_INTERVAL_SECONDS = 60;
const DAILY_LIMIT = 10;
const MAX_ATTEMPTS = 5;

/**
 * 短信验证码（AUTH-06）：只保存哈希，设置有效期、发送频率与失败次数限制。
 * 短信通道未配置时功能不可用（PRD 17 待确认事项），开发环境可用 SMS_PROVIDER=mock。
 */
@Injectable()
export class SmsService {
  constructor(@InjectRepository(SmsVerification) private readonly codes: Repository<SmsVerification>) {}

  async send(phone: string, scene: SmsScene, ip: string | null): Promise<{ sent: boolean; expiresIn: number }> {
    this.assertProvider();

    const now = new Date();
    const recent = await this.codes.findOne({
      where: { phone, scene },
      order: { createdAt: 'DESC' },
    });
    if (recent && now.getTime() - recent.createdAt.getTime() < RESEND_INTERVAL_SECONDS * 1000) {
      throw new BizException(ErrorCode.TOO_MANY_REQUESTS, '验证码发送过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }

    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const dailyCount = await this.codes
      .createQueryBuilder('code')
      .where('code.phone = :phone', { phone })
      .andWhere('code.scene = :scene', { scene })
      .andWhere('code.createdAt >= :since', { since })
      .getCount();
    if (dailyCount >= DAILY_LIMIT) {
      throw new BizException(ErrorCode.TOO_MANY_REQUESTS, '该手机号今日验证码发送次数已达上限', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = process.env.SMS_FIXED_CODE ?? String(randomInt(100000, 1000000));
    await this.codes.insert({
      phone,
      codeHash: this.hash(code),
      scene,
      expiresAt: new Date(now.getTime() + CODE_TTL_SECONDS * 1000),
      usedAt: null,
      attemptCount: 0,
      ip,
    });

    // 通道接入后在此调用服务商 API；验证码明文不写日志、不返回前端
    return { sent: true, expiresIn: CODE_TTL_SECONDS };
  }

  /** 校验成功后立即失效，原验证码不可复用 */
  async verify(phone: string, scene: SmsScene, code: string): Promise<void> {
    const record = await this.codes.findOne({
      where: { phone, scene, usedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
    if (!record) {
      throw new BizException(ErrorCode.PARAM_INVALID, '请先获取短信验证码');
    }
    if (record.expiresAt.getTime() < Date.now()) {
      throw new BizException(ErrorCode.PARAM_INVALID, '验证码已过期，请重新获取');
    }
    if (record.attemptCount >= MAX_ATTEMPTS) {
      throw new BizException(ErrorCode.TOO_MANY_REQUESTS, '验证码错误次数过多，请重新获取', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (record.codeHash !== this.hash(code)) {
      record.attemptCount += 1;
      await this.codes.save(record);
      throw new BizException(ErrorCode.PARAM_INVALID, '验证码不正确');
    }
    record.usedAt = new Date();
    await this.codes.save(record);
  }

  private hash(code: string): string {
    const pepper = process.env.SMS_CODE_PEPPER ?? 'htzk';
    return createHash('sha256').update(`${code}:${pepper}`).digest('hex');
  }

  private assertProvider(): void {
    if (!process.env.SMS_PROVIDER) {
      throw new BizException(
        ErrorCode.SERVICE_UNAVAILABLE,
        '短信通道尚未接入，暂不支持自助变更手机号，请联系管理员处理',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
