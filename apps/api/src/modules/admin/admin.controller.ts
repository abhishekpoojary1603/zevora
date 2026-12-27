import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  DataRequestStatus,
  OrderStatus,
  PaymentStatus,
  StockMovementType,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CurrentUser, Roles, type AuthSessionContext } from '../auth/auth.decorators';
import { AuthService } from '../auth/auth.service';
import { OrdersService } from '../orders/orders.service';

const approvePaymentSchema = z.object({ bankChecked: z.literal(true) }).strict();
const rejectPaymentSchema = z.object({ reason: z.string().trim().min(4).max(300) }).strict();
const updateStatusSchema = z
  .object({
    status: z.nativeEnum(OrderStatus),
    note: z.string().trim().max(280).optional(),
  })
  .strict();
const adjustStockSchema = z
  .object({
    delta: z.number().int().min(-500).max(500),
    reason: z.string().trim().min(3).max(200),
  })
  .strict();
const updateHamperPriceSchema = z
  .object({ pricePaise: z.number().int().min(100).max(50_000_000) })
  .strict();
const userStatusSchema = z.object({ status: z.enum([UserStatus.ACTIVE, UserStatus.BLOCKED]) }).strict();
const updateQrSchema = z
  .object({
    uploadId: z.string().uuid(),
    upiLabel: z.string().trim().min(4).max(120),
    totpCode: z.string().regex(/^\d{6}$/),
  })
  .strict();
const resolveDataReqSchema = z
  .object({
    status: z.nativeEnum(DataRequestStatus),
    resolutionNote: z.string().trim().min(3).max(1000),
  })
  .strict();

@Controller('admin')
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly ordersService: OrdersService,
    private readonly authService: AuthService
  ) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() auth: AuthSessionContext) {
    const [totalOrders, pendingPayments, lowStockRows] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { status: OrderStatus.VERIFICATION_PENDING } }),
      this.prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint AS count FROM "inventory"
        WHERE ("on_hand_qty" - "reserved_qty") <= "low_stock_threshold"
      `,
    ]);

    // STAFF gets fulfilment counts only — NO financial revenue totals
    let totalRevenuePaise: number | undefined;
    if (auth.role === UserRole.ADMIN) {
      const agg = await this.prisma.order.aggregate({
        _sum: { totalPaise: true },
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.PAYMENT_REJECTED] } },
      });
      totalRevenuePaise = agg._sum.totalPaise ?? 0;
    }

    return {
      totalOrders,
      pendingPayments,
      lowStockCount: Number(lowStockRows[0]?.count ?? 0),
      ...(auth.role === UserRole.ADMIN ? { totalRevenuePaise } : {}),
    };
  }

  @Get('orders')
  async listOrders(
    @CurrentUser() auth: AuthSessionContext,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: OrderStatus
  ) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const where = status ? { status } : {};

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: {
          items: true,
          user: { select: { id: true, name: true, email: true } },
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.order.count({ where }),
    ]);

    // Least-privilege projection: STAFF sees fulfilment details only (no email/prices if hidden)
    const items = orders.map((o) => {
      const hidePrice = auth.role === UserRole.STAFF && o.hidePriceFromRecipient;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        customerName: o.user.name,
        ...(auth.role === UserRole.ADMIN ? { customerEmail: o.user.email } : {}),
        deliveryDate: o.deliveryDate.toISOString().slice(0, 10),
        deliveryCity: o.deliveryCity,
        deliveryState: o.deliveryState,
        hidePriceFromRecipient: o.hidePriceFromRecipient,
        ...(hidePrice ? {} : { totalPaise: o.totalPaise }),
        latestPayment: o.payments[0]
          ? {
              id: o.payments[0].id,
              status: o.payments[0].status,
              utrLast4: o.payments[0].utrLast4,
              screenshotUploadId: o.payments[0].screenshotUploadId,
            }
          : null,
        itemCount: o.items.length,
        createdAt: o.createdAt,
      };
    });

    return { items, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
  }

  @Get('orders/:id')
  async getOrder(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found.');

    const formatted = this.ordersService.formatCustomerOrder(order);
    const hideSlipPrices = auth.role === UserRole.STAFF && order.hidePriceFromRecipient;

    return {
      ...formatted,
      customerName: order.user.name,
      ...(auth.role === UserRole.ADMIN ? { customerEmail: order.user.email } : {}),
      packingSlipOnly: hideSlipPrices,
      ...(hideSlipPrices ? { subtotalPaise: undefined, deliveryFeePaise: undefined, totalPaise: undefined } : {}),
      // Warning reminder baked into API response for payment verification screens
      verificationNotice:
        auth.role === UserRole.ADMIN
          ? 'Verify funds directly inside your bank statement. A screenshot is NOT proof of payment.'
          : undefined,
      payments:
        auth.role === UserRole.ADMIN
          ? order.payments.map((p) => ({
              id: p.id,
              status: p.status,
              amountPaise: p.amountPaise,
              utrMasked: `****${p.utrLast4}`,
              utrFull: this.crypto.decryptField(p.utrEnc),
              screenshotUploadId: p.screenshotUploadId,
              reviewReason: p.reviewReason,
              reviewedAt: p.reviewedAt,
              createdAt: p.createdAt,
            }))
          : [],
    };
  }

  @Roles(UserRole.ADMIN)
  @Post('orders/:id/payment/approve')
  async approvePayment(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(approvePaymentSchema)) _body: z.infer<typeof approvePaymentSchema>
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) throw new NotFoundException('Order not found.');
    this.ordersService.assertValidTransition(order.status, OrderStatus.PAYMENT_VERIFIED);

    const payment = order.payments[0];
    if (!payment || payment.status !== PaymentStatus.PENDING) {
      throw new ConflictException('No pending payment found to approve.');
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.VERIFIED,
          reviewedById: auth.userId,
          reviewedAt: now,
          reviewReason: 'Confirmed against bank statement.',
        },
      }),
      this.prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAYMENT_VERIFIED },
      }),
      this.prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.PAYMENT_VERIFIED,
          actorId: auth.userId,
          note: 'Admin verified bank credit.',
        },
      }),
    ]);

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'payment.approved',
      resourceType: 'payment',
      resourceId: payment.id,
      ipHash: auth.ipHash,
      metadata: { orderId: order.id, utrLast4: payment.utrLast4 },
    });

    return { orderId: order.id, status: OrderStatus.PAYMENT_VERIFIED };
  }

  @Roles(UserRole.ADMIN)
  @Post('orders/:id/payment/reject')
  async rejectPayment(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(rejectPaymentSchema)) body: z.infer<typeof rejectPaymentSchema>
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) throw new NotFoundException('Order not found.');
    this.ordersService.assertValidTransition(order.status, OrderStatus.PAYMENT_REJECTED);

    const payment = order.payments[0];
    if (!payment || payment.status !== PaymentStatus.PENDING) {
      throw new ConflictException('No pending payment found to reject.');
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.REJECTED,
          reviewedById: auth.userId,
          reviewedAt: now,
          reviewReason: body.reason,
        },
      }),
      this.prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PAYMENT_REJECTED },
      }),
      this.prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.PAYMENT_REJECTED,
          actorId: auth.userId,
          note: body.reason,
        },
      }),
    ]);

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'payment.rejected',
      resourceType: 'payment',
      resourceId: payment.id,
      ipHash: auth.ipHash,
      metadata: { orderId: order.id, reason: body.reason },
    });

    return { orderId: order.id, status: OrderStatus.PAYMENT_REJECTED };
  }

  @Patch('orders/:id/status')
  async updateOrderStatus(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(updateStatusSchema)) body: z.infer<typeof updateStatusSchema>
  ) {
    // Only ADMIN can verify or reject payments
    if (
      auth.role === UserRole.STAFF &&
      (body.status === OrderStatus.PAYMENT_VERIFIED || body.status === OrderStatus.PAYMENT_REJECTED)
    ) {
      throw new ForbiddenException('Only admins may approve or reject payments.');
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found.');
    this.ordersService.assertValidTransition(order.status, body.status);

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: body.status,
          ...(body.status === OrderStatus.DELIVERED ? { deliveredAt: new Date() } : {}),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: body.status,
          actorId: auth.userId,
          note: body.note ?? null,
        },
      });

      // On SHIPPED, convert reserved stock into fulfilled stock reduction
      if (body.status === OrderStatus.SHIPPED) {
        const reserved = await tx.stockMovement.findMany({
          where: { orderId: order.id, type: StockMovementType.RESERVE },
        });
        for (const mv of reserved) {
          const qty = Math.abs(mv.delta);
          await tx.$executeRaw`
            UPDATE "inventory"
            SET "on_hand_qty" = GREATEST(0, "on_hand_qty" - ${qty}),
                "reserved_qty" = GREATEST(0, "reserved_qty" - ${qty}),
                "version" = "version" + 1
            WHERE "id" = ${mv.inventoryId}::uuid
          `;
          await tx.stockMovement.create({
            data: {
              inventoryId: mv.inventoryId,
              orderId: order.id,
              actorId: auth.userId,
              type: StockMovementType.FULFIL,
              delta: -qty,
              reason: `Fulfilled on shipment of ${order.orderNumber}`,
            },
          });
        }
      }
    });

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'order.status_updated',
      resourceType: 'order',
      resourceId: order.id,
      ipHash: auth.ipHash,
      metadata: { from: order.status, to: body.status },
    });

    return { orderId: order.id, status: body.status };
  }

  @Roles(UserRole.ADMIN)
  @Patch('hampers/:id/price')
  async updateHamperPrice(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') hamperId: string,
    @Body(new ZodValidationPipe(updateHamperPriceSchema)) body: z.infer<typeof updateHamperPriceSchema>
  ) {
    const hamper = await this.prisma.hamper.findUnique({ where: { id: hamperId } });
    if (!hamper) throw new NotFoundException('Hamper not found.');
    const updated = await this.prisma.hamper.update({
      where: { id: hamperId },
      data: { pricePaise: body.pricePaise },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'hamper.price_updated',
      resourceType: 'hamper',
      resourceId: hamperId,
      ipHash: auth.ipHash,
      metadata: { oldPaise: hamper.pricePaise, newPaise: body.pricePaise },
    });
    return updated;
  }

  @Get('inventory')
  async getInventory() {
    const rows = await this.prisma.inventory.findMany({
      include: { product: { select: { id: true, name: true, slug: true, category: true, imagePath: true } } },
      orderBy: { onHandQty: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      product: r.product,
      onHandQty: r.onHandQty,
      reservedQty: r.reservedQty,
      availableQty: Math.max(0, r.onHandQty - r.reservedQty),
      lowStockThreshold: r.lowStockThreshold,
      isLowStock: r.onHandQty - r.reservedQty <= r.lowStockThreshold,
    }));
  }

  @Patch('inventory/:id')
  async adjustInventory(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') inventoryId: string,
    @Body(new ZodValidationPipe(adjustStockSchema)) body: z.infer<typeof adjustStockSchema>
  ) {
    const inv = await this.prisma.inventory.findUnique({ where: { id: inventoryId } });
    if (!inv) throw new NotFoundException('Inventory record not found.');
    const nextOnHand = inv.onHandQty + body.delta;
    if (nextOnHand < inv.reservedQty) {
      throw new ConflictException('Stock cannot drop below currently reserved quantity.');
    }
    const [updated] = await this.prisma.$transaction([
      this.prisma.inventory.update({
        where: { id: inventoryId },
        data: { onHandQty: nextOnHand, version: { increment: 1 } },
      }),
      this.prisma.stockMovement.create({
        data: {
          inventoryId,
          actorId: auth.userId,
          type: body.delta >= 0 ? StockMovementType.RESTOCK : StockMovementType.ADJUST,
          delta: body.delta,
          reason: body.reason,
        },
      }),
    ]);
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'inventory.adjusted',
      resourceType: 'inventory',
      resourceId: inventoryId,
      ipHash: auth.ipHash,
      metadata: { delta: body.delta, reason: body.reason },
    });
    return updated;
  }

  @Roles(UserRole.ADMIN)
  @Get('users')
  async listUsers(@Query('page') page = '1', @Query('limit') limit = '20') {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          emailVerifiedAt: true,
          totpEnabled: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.user.count(),
    ]);
    return { items: users, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
  }

  @Roles(UserRole.ADMIN)
  @Patch('users/:id/status')
  async updateUserStatus(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') userId: string,
    @Body(new ZodValidationPipe(userStatusSchema)) body: z.infer<typeof userStatusSchema>
  ) {
    if (userId === auth.userId) {
      throw new BadRequestException('Admins cannot block themselves.');
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { status: body.status } }),
      ...(body.status === UserStatus.BLOCKED
        ? [
            this.prisma.session.updateMany({
              where: { userId, revokedAt: null },
              data: { revokedAt: new Date() },
            }),
          ]
        : []),
    ]);
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: body.status === UserStatus.BLOCKED ? 'user.blocked' : 'user.unblocked',
      resourceType: 'user',
      resourceId: userId,
      ipHash: auth.ipHash,
    });
    return { id: userId, status: body.status };
  }

  @Roles(UserRole.ADMIN)
  @Get('analytics')
  async analytics() {
    const items = await this.prisma.orderItem.findMany({
      where: { order: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.PAYMENT_REJECTED] } } },
      select: { collectionName: true, tier: true, quantity: true, lineTotalPaise: true, addonsSnapshot: true },
    });
    const byCol = new Map<string, number>();
    const byTier = new Map<string, number>();
    const byAddOn = new Map<string, number>();
    for (const i of items) {
      byCol.set(i.collectionName, (byCol.get(i.collectionName) ?? 0) + i.lineTotalPaise);
      byTier.set(i.tier, (byTier.get(i.tier) ?? 0) + i.quantity);
      const snaps = Array.isArray(i.addonsSnapshot) ? (i.addonsSnapshot as { name: string }[]) : [];
      for (const s of snaps) byAddOn.set(s.name, (byAddOn.get(s.name) ?? 0) + i.quantity);
    }
    return {
      bestCollections: Array.from(byCol.entries()).map(([name, revenuePaise]) => ({ name, revenuePaise })),
      bestTiers: Array.from(byTier.entries()).map(([name, count]) => ({ name, count })),
      popularAddOns: Array.from(byAddOn.entries()).map(([name, count]) => ({ name, count })),
    };
  }

  @Roles(UserRole.ADMIN)
  @Get('feedback')
  async feedback(@Query('page') page = '1', @Query('limit') limit = '20') {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.feedback.findMany({
        include: { user: { select: { name: true } }, order: { select: { orderNumber: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.feedback.count(),
    ]);
    return { items, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
  }

  @Roles(UserRole.ADMIN)
  @Get('data-requests')
  async dataRequests(@Query('page') page = '1', @Query('limit') limit = '20') {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.dataRequest.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.dataRequest.count(),
    ]);
    return { items, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
  }

  @Roles(UserRole.ADMIN)
  @Patch('data-requests/:id')
  async resolveDataRequest(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(resolveDataReqSchema)) body: z.infer<typeof resolveDataReqSchema>
  ) {
    const updated = await this.prisma.dataRequest.update({
      where: { id },
      data: {
        status: body.status,
        resolutionNote: body.resolutionNote,
        resolvedAt: body.status === DataRequestStatus.RESOLVED ? new Date() : null,
      },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'privacy.request_updated',
      resourceType: 'data_request',
      resourceId: id,
      ipHash: auth.ipHash,
      metadata: { status: body.status },
    });
    return updated;
  }

  @Roles(UserRole.ADMIN)
  @Get('audit-logs')
  async auditLogs(@Query('page') page = '1', @Query('limit') limit = '50') {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const safePage = Math.max(1, Number(page) || 1);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) };
  }

  /** Fresh TOTP 2FA code REQUIRED to change the static UPI payment QR image. */
  @Roles(UserRole.ADMIN)
  @Post('settings/payment-qr')
  async updatePaymentQr(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(updateQrSchema)) body: z.infer<typeof updateQrSchema>
  ) {
    const freshOk = await this.authService.verifyFreshTotp(auth.userId, body.totpCode);
    if (!freshOk) {
      await this.audit.record({
        actorId: auth.userId,
        actorRole: auth.role,
        action: 'settings.qr_change_denied_bad_2fa',
        resourceType: 'app_setting',
        resourceId: 'payment_qr',
        ipHash: auth.ipHash,
      });
      throw new ForbiddenException('Fresh 2FA verification code required to update the payment QR.');
    }

    const upload = await this.prisma.upload.findUnique({ where: { id: body.uploadId } });
    if (!upload || upload.purpose !== 'QR_CONFIG' || upload.scanStatus !== 'CLEAN') {
      throw new BadRequestException('Invalid payment QR upload.');
    }

    const current = await this.prisma.appSetting.findUnique({ where: { key: 'payment_qr' } });
    const prevVersion = ((current?.value as { version?: number })?.version ?? 0) + 1;

    await this.prisma.appSetting.upsert({
      where: { key: 'payment_qr' },
      update: { value: { uploadId: upload.id, upiLabel: body.upiLabel, version: prevVersion } },
      create: { key: 'payment_qr', value: { uploadId: upload.id, upiLabel: body.upiLabel, version: prevVersion } },
    });

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'settings.payment_qr_updated',
      resourceType: 'app_setting',
      resourceId: 'payment_qr',
      ipHash: auth.ipHash,
      metadata: { uploadId: upload.id, version: prevVersion },
    });

    return { ok: true, version: prevVersion };
  }

  @Roles(UserRole.ADMIN)
  @Delete('products/:id')
  async deactivateProduct(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    const p = await this.prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'product.deactivated',
      resourceType: 'product',
      resourceId: id,
      ipHash: auth.ipHash,
    });
    return { id: p.id, isActive: p.isActive };
  }
}
