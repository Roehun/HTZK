import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { TokenPayload, TokenType } from './auth.constants';

@Injectable()
export class TokenService {
  private readonly adminTtl: number;
  private readonly employeeTtl: number;
  private readonly bindTtl: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {
    this.adminTtl = Number(config.get('ADMIN_TOKEN_TTL_SECONDS') ?? 7200);
    this.employeeTtl = Number(config.get('EMPLOYEE_TOKEN_TTL_SECONDS') ?? 604800);
    this.bindTtl = Number(config.get('BIND_TICKET_TTL_SECONDS') ?? 600);
  }

  get adminExpiresIn(): number {
    return this.adminTtl;
  }

  get employeeExpiresIn(): number {
    return this.employeeTtl;
  }

  signAdmin(adminId: string): Promise<string> {
    return this.jwt.signAsync({ sub: adminId, typ: TokenType.ADMIN }, { expiresIn: this.adminTtl });
  }

  signEmployee(employeeId: string): Promise<string> {
    return this.jwt.signAsync({ sub: employeeId, typ: TokenType.EMPLOYEE }, { expiresIn: this.employeeTtl });
  }

  signBind(openId: string, unionId: string | null): Promise<string> {
    return this.jwt.signAsync({ sub: 'bind', typ: TokenType.BIND, oid: openId, unionId: unionId ?? undefined }, { expiresIn: this.bindTtl });
  }

  /** 公文文件访问凭证：短时效，绑定员工与文件，防止地址被长期复用 */
  signFile(fileId: string, documentId: string, employeeId: string): Promise<{ token: string; expiresIn: number }> {
    const ttl = Number(this.config.get('FILE_TICKET_TTL_SECONDS') ?? 300);
    return this.jwt
      .signAsync(
        { sub: fileId, typ: TokenType.FILE, oid: documentId, unionId: employeeId },
        { expiresIn: ttl },
      )
      .then((token) => ({ token, expiresIn: ttl }));
  }

  /** 校验请求头中的令牌并确认用途；过期与非法分别给出不同错误码 */
  verify(request: Request, expected: TokenType): Promise<TokenPayload> {
    return this.verifyRaw(this.extract(request), expected);
  }

  /** 校验请求体中的令牌（如绑定凭证） */
  async verifyRaw(token: string, expected: TokenType): Promise<TokenPayload> {
    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        throw new BizException(ErrorCode.TOKEN_EXPIRED, '登录已过期，请重新登录', HttpStatus.UNAUTHORIZED);
      }
      throw new BizException(ErrorCode.TOKEN_INVALID, '登录凭证无效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    if (payload.typ !== expected) {
      throw new BizException(ErrorCode.TOKEN_INVALID, '登录凭证无效，请重新登录', HttpStatus.UNAUTHORIZED);
    }
    return payload;
  }

  private extract(request: Request): string {
    const header = request.headers.authorization;
    const [scheme, value] = (header ?? '').split(' ');
    if (scheme !== 'Bearer' || !value) {
      throw new BizException(ErrorCode.UNAUTHORIZED, '请先登录', HttpStatus.UNAUTHORIZED);
    }
    return value;
  }
}
