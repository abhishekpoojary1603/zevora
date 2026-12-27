import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ConsentPurpose, DataRequestType, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { PRIVACY_NOTICE_VERSION } from '@zevora/shared';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { RedisService } from '../../common/redis.service';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { RETENTION_CONFIG } from '../../config/retention.config';
import { CurrentUser, type AuthSessionContext } from '../auth/auth.decorators';
import { AuthService } from '../auth/auth.service';

const requestDetailsSchema = z
  .object({ details: z.string().trim().min(5).max(1000) })
  .strict();

const consentSchema = z
  .object({
    purpose: z.enum([ConsentPurpose.MARKETING]),
    granted: z.boolean(),
  })
  .strict();

const deleteAccountSchema = z
  .object({
    password: z.string().min(1).max(128),
    acknowledgeRetention: z.boolean(),
  })
  .strict();

/**
 * India DPDP Act 2023 & DPDP Rules 2025 Data Principal endpoints.
 */
@Controller('privacy')
export class PrivacyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly authService: AuthService
  ) {}

  @Get('my-data')
  async getMyData(@CurrentUser() auth: AuthSessionContext) {
    const [user, addresses, consents, requests, orderCount] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: auth.userId } }),
      this.prisma.address.findMany({ where: { userId: auth.userId } }),
      this.prisma.consent.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.dataRequest.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where: { userId: auth.userId } }),
    ]);

    return {
      noticeVersion: PRIVACY_NOTICE_VERSION,
      grievanceOfficer: {
        name: process.env.GRIEVANCE_OFFICER_NAME || 'Zevora Grievance Officer (Placeholder)',
        email: process.env.GRIEVANCE_OFFICER_EMAIL || 'privacy@zevora.example',
      },
      retentionPolicy: {
        unusedUploadsHours: RETENTION_CONFIG.unusedUploadHours,
        orderPhotosAfterDeliveryDays: RETENTION_CONFIG.orderPhotosAfterDeliveryDays,
        securityLogsDays: RETENTION_CONFIG.securityAndAuditLogsDays,
        statutoryOrderRecordsYears: RETENTION_CONFIG.anonymisedOrderRetentionYears,
      },
      profile: user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: this.crypto.decryptField(user.phoneEnc),
            adultConfirmed: user.isAdultConfirmed,
            createdAt: user.createdAt,
          }
        : null,
      savedAddressCount: addresses.length,
      orderCount,
      consents,
      requests,
      note: 'Recipient details are used solely for hamper delivery and never for marketing.',
    };
  }

  @Post('export')
  async exportMyData(@CurrentUser() auth: AuthSessionContext) {
    const rl = await this.redis.consumeRateLimit(`export:${auth.userId}`, 3, 3600);
    if (!rl.allowed) {
      throw new ForbiddenException('Too many data exports. Please wait an hour.');
    }

    const [user, addresses, orders, consents, feedback] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: auth.userId } }),
      this.prisma.address.findMany({ where: { userId: auth.userId } }),
      this.prisma.order.findMany({
        where: { userId: auth.userId },
        include: { items: true, payments: { select: { id: true, status: true, utrLast4: true, amountPaise: true, createdAt: true } } },
      }),
      this.prisma.consent.findMany({ where: { userId: auth.userId } }),
      this.prisma.feedback.findMany({ where: { userId: auth.userId } }),
    ]);

    await this.prisma.dataRequest.create({
      data: {
        userId: auth.userId,
        type: DataRequestType.EXPORT,
        status: 'RESOLVED',
        details: 'Self-service JSON data export.',
        resolvedAt: new Date(),
      },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'privacy.data_exported',
      resourceType: 'user',
      resourceId: auth.userId,
      ipHash: auth.ipHash,
    });

    return {
      exportedAt: new Date().toISOString(),
      noticeVersion: PRIVACY_NOTICE_VERSION,
      profile: user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: this.crypto.decryptField(user.phoneEnc),
            createdAt: user.createdAt,
          }
        : null,
      addresses: addresses.map((a) => ({
        id: a.id,
        label: a.label,
        city: a.city,
        state: a.state,
        pinCode: a.pinCode,
        recipientName: this.crypto.decryptField(a.recipientNameEnc),
        phone: this.crypto.decryptField(a.phoneEnc),
        line1: this.crypto.decryptField(a.line1Enc),
        line2: a.line2Enc ? this.crypto.decryptField(a.line2Enc) : '',
      })),
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        totalPaise: o.totalPaise,
        items: o.items,
        payments: o.payments,
        createdAt: o.createdAt,
      })),
      consents,
      feedback,
    };
  }

  @Post('consents')
  async updateConsent(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(consentSchema)) body: z.infer<typeof consentSchema>
  ) {
    const now = new Date();
    const record = await this.prisma.consent.create({
      data: {
        userId: auth.userId,
        noticeVersion: PRIVACY_NOTICE_VERSION,
        purpose: body.purpose,
        granted: body.granted,
        grantedAt: now,
        withdrawnAt: body.granted ? null : now,
      },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: body.granted ? 'privacy.consent_granted' : 'privacy.consent_withdrawn',
      resourceType: 'consent',
      resourceId: record.id,
      metadata: { purpose: body.purpose },
    });
    return record;
  }

  @Post('consents/withdraw')
  async withdrawMarketing(@CurrentUser() auth: AuthSessionContext) {
    const now = new Date();
    const record = await this.prisma.consent.create({
      data: {
        userId: auth.userId,
        noticeVersion: PRIVACY_NOTICE_VERSION,
        purpose: ConsentPurpose.MARKETING,
        granted: false,
        grantedAt: now,
        withdrawnAt: now,
      },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'privacy.consent_withdrawn',
      resourceType: 'consent',
      resourceId: record.id,
      metadata: { purpose: ConsentPurpose.MARKETING },
    });
    return { message: 'Marketing consent withdrawn.', record };
  }

  @Post('correction')
  async requestCorrection(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(requestDetailsSchema)) body: z.infer<typeof requestDetailsSchema>
  ) {
    return this.prisma.dataRequest.create({
      data: {
        userId: auth.userId,
        type: DataRequestType.CORRECTION,
        details: body.details,
      },
    });
  }

  @Post('complaints')
  async submitComplaint(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(requestDetailsSchema)) body: z.infer<typeof requestDetailsSchema>
  ) {
    const reqRecord = await this.prisma.dataRequest.create({
      data: {
        userId: auth.userId,
        type: DataRequestType.COMPLAINT,
        details: body.details,
      },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'privacy.complaint_raised',
      resourceType: 'data_request',
      resourceId: reqRecord.id,
    });
    return reqRecord;
  }

  @Get('requests')
  async myRequests(@CurrentUser() auth: AuthSessionContext) {
    return this.prisma.dataRequest.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  @HttpCode(200)
  @Post('delete-account')
  async deleteAccount(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(deleteAccountSchema)) body: z.infer<typeof deleteAccountSchema>,
    @Res({ passthrough: true }) res: Response
  ) {
    if (!body.acknowledgeRetention) {
      throw new BadRequestException(
        'Please acknowledge that legally required transaction and security logs are retained.'
      );
    }
    const valid = await this.authService.verifyPasswordForReauth(auth.userId, body.password);
    if (!valid) {
      throw new UnauthorizedException('Incorrect password.');
    }

    const now = new Date();
    const anonymisedEmail = `deleted-${auth.userId}@anonymised.invalid`;
    const wipedEnc = this.crypto.encryptField('DELETED');

    await this.prisma.$transaction([
      // Erase personal addresses, cart, wishlists & tokens
      this.prisma.address.deleteMany({ where: { userId: auth.userId } }),
      this.prisma.cart.deleteMany({ where: { userId: auth.userId } }),
      this.prisma.wishlist.deleteMany({ where: { userId: auth.userId } }),
      this.prisma.verificationToken.deleteMany({ where: { userId: auth.userId } }),
      // Revoke every session immediately
      this.prisma.session.updateMany({
        where: { userId: auth.userId },
        data: { revokedAt: now },
      }),
      // Anonymise user row (keeps FK integrity for statutory orders & audit logs)
      this.prisma.user.update({
        where: { id: auth.userId },
        data: {
          name: 'Deleted User',
          email: anonymisedEmail,
          phoneEnc: wipedEnc,
          passwordHash: 'DELETED_ACCOUNT',
          totpSecretEnc: null,
          totpEnabled: false,
          recoveryCodeHashes: [],
          status: UserStatus.DELETED,
          deletedAt: now,
        },
      }),
      // Anonymise delivery PII on historical orders (keeps financial totals for statutory accounting)
      this.prisma.order.updateMany({
        where: { userId: auth.userId },
        data: { deliverySnapshotEnc: wipedEnc },
      }),
      this.prisma.dataRequest.create({
        data: {
          userId: auth.userId,
          type: DataRequestType.DELETION,
          status: 'RESOLVED',
          details: 'Self-service account deletion & PII anonymisation completed.',
          resolvedAt: now,
        },
      }),
    ]);

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'privacy.account_deleted_anonymised',
      resourceType: 'user',
      resourceId: auth.userId,
    });

    const cookieName = process.env.SESSION_COOKIE_NAME || 'zevora_sid';
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/' });

    return {
      message:
        'Your personal data has been erased or anonymised. Statutory order totals and immutable security logs are retained as required by law.',
    };
  }
}
