import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { ErrorCode } from '../errors/error-code';

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T | null;
  requestId: string;
}

/** 成功响应统一包裹为 { code: 0, message, data, requestId } */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    const request = context.switchToHttp().getRequest();
    return next.handle().pipe(
      map((data) => ({
        code: ErrorCode.OK,
        message: 'ok',
        data: data ?? null,
        requestId: request.requestId ?? '',
      })),
    );
  }
}
