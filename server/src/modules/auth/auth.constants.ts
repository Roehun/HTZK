/** 令牌用途：区分管理员、员工与绑定临时凭证，防止跨端复用 */
export enum TokenType {
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE',
  /** 未绑定员工时下发的短时效凭证，仅可用于 /employee/auth/bind */
  BIND = 'BIND',
  /** 公文文件短时效访问凭证，仅可用于文件预览与下载 */
  FILE = 'FILE',
}

export interface TokenPayload {
  /** 管理员ID、员工ID；BIND 类型为 openid 的哈希占位，不直接存 openid */
  sub: string;
  typ: TokenType;
  /** 仅 BIND 类型携带：微信 openid */
  oid?: string;
  unionId?: string;
}
