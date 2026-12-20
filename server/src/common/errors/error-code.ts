/**
 * 统一错误码。业务成功统一返回 0，其余按「HTTP 状态 + 序号」编排，
 * 前端据 code 展示可理解文案，后端据 requestId 关联日志。
 */
export enum ErrorCode {
  OK = 0,
  PARAM_INVALID = 40001,
  UNAUTHORIZED = 40101,
  TOKEN_EXPIRED = 40102,
  TOKEN_INVALID = 40103,
  FORBIDDEN = 40301,
  ACCOUNT_DISABLED = 40302,
  NOT_FOUND = 40401,
  CONFLICT = 40901,
  TOO_MANY_REQUESTS = 42901,
  INTERNAL_ERROR = 50001,
  SERVICE_UNAVAILABLE = 50301,
}

/** HTTP 状态码 → 默认错误码，未命中时按 500 处理 */
export function mapHttpStatusToErrorCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.PARAM_INVALID;
    case 401:
      return ErrorCode.UNAUTHORIZED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.NOT_FOUND;
    case 409:
      return ErrorCode.CONFLICT;
    case 429:
      return ErrorCode.TOO_MANY_REQUESTS;
    case 503:
      return ErrorCode.SERVICE_UNAVAILABLE;
    default:
      return ErrorCode.INTERNAL_ERROR;
  }
}
