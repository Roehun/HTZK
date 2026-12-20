import { Injectable, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BizException } from '../../../common/errors/biz.exception';
import { ErrorCode } from '../../../common/errors/error-code';

interface Code2SessionResponse {
  openid?: string;
  unionid?: string;
  session_key?: string;
  errcode?: number;
  errmsg?: string;
}

export interface WechatSession {
  openId: string;
  unionId: string | null;
}

/**
 * 微信登录凭证校验适配层。
 * session_key 只在本次调用内使用，不落库、不返回前端（PRD AUTH-01）。
 */
@Injectable()
export class WechatService {
  private readonly appId?: string;
  private readonly secret?: string;

  constructor(config: ConfigService) {
    this.appId = config.get<string>('WECHAT_APPID');
    this.secret = config.get<string>('WECHAT_SECRET');
  }

  async code2Session(code: string): Promise<WechatSession> {
    if (!this.appId || !this.secret) {
      throw new BizException(
        ErrorCode.SERVICE_UNAVAILABLE,
        '微信登录未配置，请联系管理员',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', this.appId);
    url.searchParams.set('secret', this.secret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');

    let body: Code2SessionResponse;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      body = (await response.json()) as Code2SessionResponse;
    } catch {
      throw new BizException(ErrorCode.SERVICE_UNAVAILABLE, '微信服务暂时不可用，请稍后重试', HttpStatus.SERVICE_UNAVAILABLE);
    }

    if (body.errcode || !body.openid) {
      // 40029：code 无效；45011：频率限制；其余按登录失败处理，不向前端暴露微信原始错误
      throw new BizException(ErrorCode.UNAUTHORIZED, '微信登录失败，请重新进入小程序', HttpStatus.UNAUTHORIZED);
    }

    return { openId: body.openid, unionId: body.unionid ?? null };
  }
}
