import { Request } from 'express';

/** 登录主体类型 */
export type ActorType = 'ADMIN' | 'EMPLOYEE';

export interface RequestActor {
  type: ActorType;
  id: string;
  /** 仅管理员有值，权限取并集 */
  roles: string[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
      actor?: RequestActor;
    }
  }
}

export type ActorRequest = Request & { actor: RequestActor };
