import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-code';

/** 业务异常：携带面向用户的错误码与提示，由全局过滤器统一输出 */
export class BizException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, status);
  }
}
