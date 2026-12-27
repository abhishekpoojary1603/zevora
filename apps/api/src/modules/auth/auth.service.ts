import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import {
  ConsentPurpose,
  TokenPurpose,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { PRIVACY_NOTICE_VERSION } from '@zevora/shared';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { RedisService } from '../../common/redis.service';
import { RETENTION_CONFIG } from '../../config/retention.config';
import { MailService } from './mail.service';
import type { AuthSessionContext } from './auth.decorators';

const ARGON2_OPTIONS: argon2.Options & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly mail: MailService
  ) {
    authenticator.options = { window: 1 };
  }

  private sessionExpiryFor(role: UserRole): Date {
    const now = Date.now();
    const ttlMs =
      role === UserRole.CUSTOMER
        ? RETENTION_CONFIG.customerSessionAbsoluteDays * 86_400_000
        : RETENTION_CONFIG.staffSessionAbsoluteHours * 3_600_000;
    return new Date(now + ttlMs);
  }

  async register(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    adultConfirmed: boolean;
    accountNoticeAccepted: boolean;
    marketingConsent?: boolean;
    ip: string;
  }): Promise<{ message: string }> {
    const ipHash = this.crypto.hmacIndex(input.ip);
    const email = input.email.trim().toLowerCase();

    const rl = await this.redis.consumeRateLimit(`register:${ipHash}`, 8, 900);
    if (!rl.allowed) {
      throw new ForbiddenException('Too many registration attempts. Please try again later.');
    }

    if (!input.adultConfirmed || !input.accountNoticeAccepted) {
      throw new BadRequestException(
        'You must confirm you are 18+ and accept the privacy notice to create an account.'
      );
    }

    const strengthError = this.crypto.validatePasswordStrength(input.password, email);
    if (strengthError) throw new BadRequestException(strengthError);

    // Do NOT reveal whether an email is already registered (uniform response).
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      await this.audit.record({
        actorRole: 'ANONYMOUS',
        action: 'auth.register_duplicate_suppressed',
        resourceType: 'user',
        ipHash,
      });
      return {
        message: 'If this email is eligible, a verification link has been sent.',
      };
    }

    const passwordHash = await argon2.hash(input.password, ARGON2_OPTIONS);
    const phoneEnc = this.crypto.encryptField(input.phone.trim());
    const rawVerifyToken = this.crypto.generateOpaqueToken(32);

    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name.trim(),
          email,
          phoneEnc,
          passwordHash,
          role: UserRole.CUSTOMER, // Never allow role escalation from public signup
          status: UserStatus.ACTIVE,
          isAdultConfirmed: true,
        },
      });

      const now = new Date();
      await tx.consent.createMany({
        data: [
          {
            userId: user.id,
            noticeVersion: PRIVACY_NOTICE_VERSION,
            purpose: ConsentPurpose.ACCOUNT_DELIVERY,
            granted: true,
            grantedAt: now,
          },
          {
            userId: user.id,
            noticeVersion: PRIVACY_NOTICE_VERSION,
            purpose: ConsentPurpose.AGE_18_CONFIRMATION,
            granted: true,
            grantedAt: now,
          },
          {
            userId: user.id,
            noticeVersion: PRIVACY_NOTICE_VERSION,
            purpose: ConsentPurpose.MARKETING,
            granted: Boolean(input.marketingConsent),
            grantedAt: now,
            withdrawnAt: input.marketingConsent ? null : now,
          },
        ],
      });

      await tx.verificationToken.create({
        data: {
          userId: user.id,
          purpose: TokenPurpose.EMAIL_VERIFY,
          tokenHash: this.crypto.hashToken(rawVerifyToken),
          expiresAt: new Date(
            Date.now() + RETENTION_CONFIG.emailVerifyTokenHours * 3_600_000
          ),
        },
      });
    });

    await this.mail.sendVerificationEmail(email, rawVerifyToken);
    return {
      message: 'If this email is eligible, a verification link has been sent.',
    };
  }

  async verifyEmail(rawToken: string): Promise<{ message: string }> {
    const tokenHash = this.crypto.hashToken(rawToken);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
    });
    if (
      !record ||
      record.purpose !== TokenPurpose.EMAIL_VERIFY ||
      record.usedAt !== null ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Invalid or expired verification link.');
    }

    await this.prisma.$transaction([
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);

    return { message: 'Email verified successfully. You may now sign in.' };
  }

  async login(input: {
    email: string;
    password: string;
    ip: string;
    userAgent?: string;
    previousSessionId?: string;
  }): Promise<{
    rawSessionToken: string;
    csrfSecret: string;
    expiresAt: Date;
    user: {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      emailVerified: boolean;
      requiresMfaSetup: boolean;
      requiresMfaVerify: boolean;
    };
  }> {
    const email = input.email.trim().toLowerCase();
    const ipHash = this.crypto.hmacIndex(input.ip);
    const acctHash = this.crypto.hmacIndex(email);

    // Rate limit by BOTH IP and account
    const ipRl = await this.redis.consumeRateLimit(`login:ip:${ipHash}`, 20, 600);
    const acctRl = await this.redis.consumeRateLimit(`login:acct:${acctHash}`, 8, 600);
    if (!ipRl.allowed || !acctRl.allowed) {
      await this.audit.record({
        actorRole: 'ANONYMOUS',
        action: 'auth.login_rate_limited',
        resourceType: 'session',
        ipHash,
      });
      throw new ForbiddenException('Too many login attempts. Please wait and try again.');
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== UserStatus.ACTIVE) {
      // Constant-work dummy delay to mitigate user enumeration timing
      await new Promise((r) => setTimeout(r, 250));
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.audit.record({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login_locked',
        resourceType: 'user',
        resourceId: user.id,
        ipHash,
      });
      throw new ForbiddenException('Account temporarily locked. Please try again shortly.');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      const nextFails = user.failedLoginCount + 1;
      // Progressive delay / temporary lock after repeated failures
      const delayMs = Math.min(2000, nextFails * 250);
      const lockedUntil = nextFails >= 5 ? new Date(Date.now() + 15 * 60_000) : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: nextFails, lockedUntil },
      });
      await this.audit.record({
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.login_failed',
        resourceType: 'user',
        resourceId: user.id,
        ipHash,
        metadata: { failCount: nextFails },
      });
      await new Promise((r) => setTimeout(r, delayMs));
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Rotate session: revoke previous session if present
    if (input.previousSessionId) {
      await this.prisma.session
        .update({
          where: { id: input.previousSessionId },
          data: { revokedAt: new Date() },
        })
        .catch(() => undefined);
    }

    const rawSessionToken = this.crypto.generateOpaqueToken(32);
    const csrfSecret = this.crypto.generateOpaqueToken(24);
    const expiresAt = this.sessionExpiryFor(user.role);
    const isPrivileged = user.role === UserRole.ADMIN || user.role === UserRole.STAFF;

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      }),
      this.prisma.session.create({
        data: {
          userId: user.id,
          tokenHash: this.crypto.hashToken(rawSessionToken),
          csrfSecret,
          deviceSummary: (input.userAgent || '').slice(0, 180) || null,
          ipHash,
          mfaVerified: !isPrivileged, // Admin/Staff MUST pass 2FA step next
          expiresAt,
        },
      }),
    ]);

    await this.audit.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'auth.login_success',
      resourceType: 'user',
      resourceId: user.id,
      ipHash,
    });

    return {
      rawSessionToken,
      csrfSecret,
      expiresAt,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: Boolean(user.emailVerifiedAt),
        requiresMfaSetup: isPrivileged && !user.totpEnabled,
        requiresMfaVerify: isPrivileged && user.totpEnabled,
      },
    };
  }

  async setupTotp(auth: AuthSessionContext): Promise<{
    otpauthUrl: string;
    manualKey: string;
  }> {
    if (auth.role === UserRole.CUSTOMER) {
      throw new ForbiddenException('Authenticator 2FA setup is managed for staff/admin accounts.');
    }
    const secret = authenticator.generateSecret(20);
    const enc = this.crypto.encryptField(secret);
    await this.prisma.user.update({
      where: { id: auth.userId },
      data: { totpSecretEnc: enc, totpEnabled: false },
    });
    const otpauthUrl = authenticator.keyuri(auth.email, 'Zevora Admin', secret);
    return { otpauthUrl, manualKey: secret };
  }

  async enableTotp(
    auth: AuthSessionContext,
    code: string
  ): Promise<{ recoveryCodes: string[] }> {
    const user = await this.prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user?.totpSecretEnc) {
      throw new BadRequestException('Run 2FA setup before enabling.');
    }
    const secret = this.crypto.decryptField(user.totpSecretEnc);
    if (!authenticator.verify({ token: code.trim(), secret })) {
      throw new BadRequestException('Invalid authenticator code.');
    }

    // Generate 8 single-use recovery codes (store ONLY hashes)
    const recoveryCodes = Array.from({ length: 8 }, () =>
      this.crypto.generateOpaqueToken(6).toUpperCase()
    );
    const recoveryCodeHashes = recoveryCodes.map((c) => this.crypto.hashToken(c));

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: auth.userId },
        data: { totpEnabled: true, recoveryCodeHashes },
      }),
      this.prisma.session.update({
        where: { id: auth.sessionId },
        data: { mfaVerified: true },
      }),
    ]);

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'auth.2fa_enabled',
      resourceType: 'user',
      resourceId: auth.userId,
      ipHash: auth.ipHash,
    });

    return { recoveryCodes };
  }

  async verifyFreshTotp(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.totpEnabled || !user.totpSecretEnc) return false;
    const secret = this.crypto.decryptField(user.totpSecretEnc);
    return authenticator.verify({ token: code.trim(), secret });
  }

  async verifyMfaLogin(
    auth: AuthSessionContext,
    code: string
  ): Promise<{ mfaVerified: true }> {
    const rl = await this.redis.consumeRateLimit(`mfa:${auth.userId}`, 6, 300);
    if (!rl.allowed) {
      throw new ForbiddenException('Too many 2FA attempts. Please wait 5 minutes.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user?.totpEnabled || !user.totpSecretEnc) {
      throw new BadRequestException('Two-factor authentication is not yet enabled.');
    }

    const clean = code.trim();
    const secret = this.crypto.decryptField(user.totpSecretEnc);
    let ok = /^\d{6}$/.test(clean) && authenticator.verify({ token: clean, secret });

    // Check single-use recovery codes if not a 6-digit TOTP
    if (!ok && Array.isArray(user.recoveryCodeHashes)) {
      const candidateHash = this.crypto.hashToken(clean.toUpperCase());
      const hashes = user.recoveryCodeHashes as string[];
      if (hashes.includes(candidateHash)) {
        ok = true;
        await this.prisma.user.update({
          where: { id: user.id },
          data: { recoveryCodeHashes: hashes.filter((h) => h !== candidateHash) },
        });
      }
    }

    if (!ok) {
      await this.audit.record({
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'auth.2fa_failed',
        resourceType: 'user',
        resourceId: auth.userId,
        ipHash: auth.ipHash,
      });
      throw new UnauthorizedException('Invalid verification or recovery code.');
    }

    await this.prisma.session.update({
      where: { id: auth.sessionId },
      data: { mfaVerified: true },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'auth.2fa_verified',
      resourceType: 'session',
      resourceId: auth.sessionId,
      ipHash: auth.ipHash,
    });
    return { mfaVerified: true };
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.session
      .update({
        where: { id: sessionId },
        data: { revokedAt: new Date() },
      })
      .catch(() => undefined);
  }

  async logoutAll(auth: AuthSessionContext): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'auth.logout_all_devices',
      resourceType: 'user',
      resourceId: auth.userId,
      ipHash: auth.ipHash,
    });
  }

  async forgotPassword(email: string, ip: string): Promise<{ message: string }> {
    const ipHash = this.crypto.hmacIndex(ip);
    const rl = await this.redis.consumeRateLimit(`forgot:${ipHash}`, 8, 900);
    if (!rl.allowed) {
      return { message: 'If an account exists for that email, a reset link has been sent.' };
    }

    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (user && user.status === UserStatus.ACTIVE) {
      const rawToken = this.crypto.generateOpaqueToken(32);
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          purpose: TokenPurpose.PASSWORD_RESET,
          tokenHash: this.crypto.hashToken(rawToken),
          expiresAt: new Date(
            Date.now() + RETENTION_CONFIG.passwordResetTokenMinutes * 60_000
          ),
        },
      });
      await this.mail.sendPasswordResetEmail(user.email, rawToken);
    }
    return { message: 'If an account exists for that email, a reset link has been sent.' };
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<{ message: string }> {
    const tokenHash = this.crypto.hashToken(rawToken);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (
      !record ||
      record.purpose !== TokenPurpose.PASSWORD_RESET ||
      record.usedAt !== null ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Invalid or expired password reset link.');
    }

    const strengthErr = this.crypto.validatePasswordStrength(newPassword, record.user.email);
    if (strengthErr) throw new BadRequestException(strengthErr);

    const passwordHash = await argon2.hash(newPassword, ARGON2_OPTIONS);
    const now = new Date();

    // Revoke ALL active sessions upon password reset
    await this.prisma.$transaction([
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: now },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
      }),
      this.prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    await this.audit.record({
      actorId: record.userId,
      actorRole: record.user.role,
      action: 'auth.password_reset_completed',
      resourceType: 'user',
      resourceId: record.userId,
    });

    return { message: 'Password updated. All previous sessions have been signed out.' };
  }

  async verifyPasswordForReauth(userId: string, password: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return false;
    return argon2.verify(user.passwordHash, password);
  }

  async ensureUniqueEmailError(): Promise<never> {
    throw new ConflictException('Unable to complete registration.');
  }
}
