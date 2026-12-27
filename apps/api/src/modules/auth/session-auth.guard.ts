import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { RETENTION_CONFIG } from '../../config/retention.config';
import {
  ALLOW_PRE_MFA_KEY,
  IS_PUBLIC_KEY,
  ROLES_KEY,
  SKIP_CSRF_KEY,
  type AuthSessionContext,
} from './auth.decorators';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const allowPreMfa = this.reflector.getAllAndOverride<boolean>(ALLOW_PRE_MFA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );

    const req = context.switchToHttp().getRequest<Request & { auth?: AuthSessionContext }>();
    const res = context.switchToHttp().getResponse<Response>();
    const cookieName = process.env.SESSION_COOKIE_NAME || 'zevora_sid';
    const rawToken = req.cookies?.[cookieName] as string | undefined;

    if (!rawToken) {
      if (isPublic) return true;
      throw new UnauthorizedException('Please sign in to continue.');
    }

    const tokenHash = this.crypto.hashToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    const now = new Date();
    const isExpired = !session || session.revokedAt !== null || session.expiresAt <= now;
    const isUserDisabled = !session || session.user.status !== UserStatus.ACTIVE;

    // Enforce idle expiration (shorter for ADMIN/STAFF)
    const idleMs = session
      ? session.user.role === UserRole.CUSTOMER
        ? RETENTION_CONFIG.customerSessionIdleHours * 3600_000
        : RETENTION_CONFIG.staffSessionIdleMinutes * 60_000
      : 0;
    const isIdle = session ? now.getTime() - session.lastSeenAt.getTime() > idleMs : true;

    if (isExpired || isUserDisabled || isIdle) {
      if (session && !session.revokedAt) {
        await this.prisma.session.update({
          where: { id: session.id },
          data: { revokedAt: now },
        });
      }
      res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/' });
      if (isPublic) return true;
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }

    const ipHash = this.crypto.hmacIndex(req.ip || 'unknown');
    req.auth = {
      sessionId: session.id,
      userId: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      mfaVerified: session.mfaVerified,
      totpEnabled: session.user.totpEnabled,
      csrfSecret: session.csrfSecret,
      ipHash,
    };

    // CSRF validation on EVERY state-changing request bound to a session
    if (STATE_CHANGING_METHODS.has(req.method) && !skipCsrf) {
      const providedCsrf = req.headers['x-csrf-token'];
      if (
        typeof providedCsrf !== 'string' ||
        !this.crypto.safeEqual(providedCsrf, session.csrfSecret)
      ) {
        throw new ForbiddenException('Invalid or missing CSRF token.');
      }
    }

    // Update idle activity timestamp (throttled: only write if >60s old)
    if (now.getTime() - session.lastSeenAt.getTime() > 60_000) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      });
    }

    if (isPublic) return true;

    // Mandatory authenticator-app 2FA for ADMIN & STAFF before accessing protected routes
    const isPrivileged =
      session.user.role === UserRole.ADMIN || session.user.role === UserRole.STAFF;
    if (isPrivileged && !allowPreMfa && (!session.user.totpEnabled || !session.mfaVerified)) {
      throw new ForbiddenException('Two-factor authentication is required.');
    }

    // Deny-by-default role check
    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(session.user.role)) {
      throw new ForbiddenException('You do not have permission to access this resource.');
    }

    return true;
  }
}
