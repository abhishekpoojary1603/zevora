import {
  SetMetadata,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { UserRole } from '@prisma/client';

export interface AuthSessionContext {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  mfaVerified: boolean;
  totpEnabled: boolean;
  csrfSecret: string;
  ipHash: string;
}

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const ALLOW_PRE_MFA_KEY = 'allowPreMfa';
export const AllowPreMfa = () => SetMetadata(ALLOW_PRE_MFA_KEY, true);

export const SKIP_CSRF_KEY = 'skipCsrf';
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthSessionContext => {
    const req = ctx.switchToHttp().getRequest<{ auth?: AuthSessionContext }>();
    return req.auth!;
  }
);
