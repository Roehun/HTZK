import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { ErrorCode, mapHttpStatusToErrorCode } from '../errors/error-code';

interface ErrorPayload {
  code: number;
  message: string;
}

/**
 * 全局异常出口：所有失败响应保持 { code, message, data: null, requestId } 结构，
 * 5xx 记录完整堆栈，4xx 只记录摘要，避免日志被参数错误淹没。
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.requestId ?? '';

    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = this.toPayload(exception, status);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const stack = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`[${requestId}] ${request.method} ${request.url} -> ${status}`, stack);
    } else {
      this.logger.warn(`[${requestId}] ${request.method} ${request.url} -> ${status} ${payload.message}`);
    }

    response.status(status).json({ ...payload, data: null, requestId });
  }

  private toPayload(exception: unknown, status: number): ErrorPayload {
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        const message = record.message;
        return {
          code: typeof record.code === 'number' ? record.code : mapHttpStatusToErrorCode(status),
          message: Array.isArray(message) ? message.join('; ') : String(message ?? exception.message),
        };
      }
      return { code: mapHttpStatusToErrorCode(status), message: String(body) };
    }
    // 非 HttpException 一律视为未预期异常，不把内部细节暴露给调用方
    return { code: ErrorCode.INTERNAL_ERROR, message: '服务异常，请稍后重试' };
  }
}
