import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, OrderStatus, PaymentStatus, StockMovementType, UserRole } from '@prisma/client';
import { randomInt } from 'node:crypto';
import {
  ALLOWED_ORDER_TRANSITIONS,
  CANCELLABLE_ORDER_STATUSES,
  ORDER_STATUS_CUSTOMER_LABELS,
  getTodayIST,
} from '@zevora/shared';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { AuditService } from '../../common/audit.service';
import { RETENTION_CONFIG } from '../../config/retention.config';
import type { AuthSessionContext } from '../auth/auth.decorators';
import {
  PricingService,
  type ProductCustomisationInput,
  type SelectedAddOnInput,
} from './pricing.service';
import { StaticUpiQrProvider } from './payment-provider.interface';

@Injectable()
export class OrdersService {
  private readonly paymentProvider = new StaticUpiQrProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService
  ) {}

  private generateOrderNumber(): string {
    const year = new Date().getUTCFullYear();
    const num = randomInt(100000, 999999);
    return `ZEV-${year}-${num}`;
  }

  async createOrder(input: {
    auth: AuthSessionContext;
    idempotencyKey: string;
    items: Array<{
      hamperId: string;
      quantity: number;
      products: ProductCustomisationInput[];
      addons: SelectedAddOnInput[];
    }>;
    delivery: {
      recipientName: string;
      phone: string;
      line1: string;
      line2?: string;
      city: string;
      state: string;
      pinCode: string;
      deliveryDate: string;
      giftMessage?: string;
      hidePrice: boolean;
    };
  }) {
    if (!input.idempotencyKey || input.idempotencyKey.length < 8) {
      throw new BadRequestException('Idempotency-Key header is required.');
    }

    // Return existing order cleanly on duplicate click
    const existing = await this.prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true },
    });
    if (existing) {
      if (existing.userId !== input.auth.userId) {
        throw new ConflictException('Idempotency key conflict.');
      }
      return this.formatCustomerOrder(existing);
    }

    // Validate delivery date >= today in IST
    if (input.delivery.deliveryDate < getTodayIST()) {
      throw new BadRequestException('Delivery date cannot be in the past.');
    }

    // Compute ALL prices & validate rules strictly on server
    const priced = await this.pricing.validateAndPriceItems(input.auth.userId, input.items);

    const encryptedDelivery = this.crypto.encryptField(
      JSON.stringify({
        recipientName: input.delivery.recipientName.trim(),
        phone: input.delivery.phone.trim(),
        line1: input.delivery.line1.trim(),
        line2: input.delivery.line2?.trim() || '',
        giftMessage: input.delivery.giftMessage?.trim() || '',
      })
    );

    const paymentExpiresAt = new Date(
      Date.now() + RETENTION_CONFIG.unpaidOrderExpiryMinutes * 60_000
    );

    // Aggregate needed stock per product across all order lines
    const neededByProduct = new Map<string, number>();
    for (const line of priced.lines) {
      for (const req of line.productIdsToReserve) {
        neededByProduct.set(req.productId, (neededByProduct.get(req.productId) ?? 0) + req.qty);
      }
    }

    // Atomic transaction: reserve stock + create order + snapshot items + link uploads
    const order = await this.prisma.$transaction(
      async (tx) => {
        // Reserve stock using conditional UPDATE so two concurrent buyers CANNOT take the last item
        for (const [productId, qty] of neededByProduct.entries()) {
          const updatedCount = await tx.$executeRaw`
            UPDATE "inventory"
            SET "reserved_qty" = "reserved_qty" + ${qty},
                "version" = "version" + 1,
                "updated_at" = NOW()
            WHERE "product_id" = ${productId}::uuid
              AND ("on_hand_qty" - "reserved_qty") >= ${qty}
          `;
          if (updatedCount !== 1) {
            throw new ConflictException(
              'One or more keepsake items just ran out of stock. Please adjust your hamper.'
            );
          }
        }

        const created = await tx.order.create({
          data: {
            orderNumber: this.generateOrderNumber(),
            userId: input.auth.userId,
            idempotencyKey: input.idempotencyKey,
            status: OrderStatus.PENDING_PAYMENT,
            subtotalPaise: priced.subtotalPaise,
            deliveryFeePaise: priced.deliveryFeePaise,
            totalPaise: priced.totalPaise,
            deliverySnapshotEnc: encryptedDelivery,
            deliveryCity: input.delivery.city.trim(),
            deliveryState: input.delivery.state.trim(),
            deliveryPinCode: input.delivery.pinCode.trim(),
            deliveryDate: new Date(`${input.delivery.deliveryDate}T00:00:00.000Z`),
            hidePriceFromRecipient: input.delivery.hidePrice,
            paymentExpiresAt,
            items: {
              create: priced.lines.map((l) => ({
                hamperId: l.hamperId,
                collectionName: l.collectionName,
                hamperName: l.hamperName,
                tier: l.tier,
                quantity: l.quantity,
                unitBasePaise: l.unitBasePaise,
                unitAddonsPaise: l.unitAddonsPaise,
                lineTotalPaise: l.lineTotalPaise,
                customisationSnapshot: l.customisationSnapshot as Prisma.InputJsonValue,
                addonsSnapshot: l.addonsSnapshot as unknown as Prisma.InputJsonValue,
              })),
            },
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: OrderStatus.PENDING_PAYMENT,
                actorId: input.auth.userId,
                note: 'Order created and stock reserved.',
              },
            },
          },
          include: { items: true },
        });

        // Write append-only stock movement entries
        for (const [productId, qty] of neededByProduct.entries()) {
          const inv = await tx.inventory.findUnique({ where: { productId } });
          if (inv) {
            await tx.stockMovement.create({
              data: {
                inventoryId: inv.id,
                orderId: created.id,
                actorId: input.auth.userId,
                type: StockMovementType.RESERVE,
                delta: -qty,
                reason: `Reserved for ${created.orderNumber}`,
              },
            });
          }
        }

        // Link resin art uploads to this order (clears 24h unused TTL)
        const uploadIds = priced.lines.flatMap((l) => l.uploadIdsToLink);
        if (uploadIds.length > 0) {
          await tx.upload.updateMany({
            where: { id: { in: uploadIds }, ownerId: input.auth.userId },
            data: { orderId: created.id, expiresAt: null },
          });
        }

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return this.formatCustomerOrder(order);
  }

  async submitPayment(input: {
    auth: AuthSessionContext;
    orderId: string;
    idempotencyKey: string;
    utr: string;
    screenshotUploadId?: string;
  }) {
    const cleanUtr = input.utr.trim().toUpperCase();
    if (!/^[A-Z0-9]{8,22}$/.test(cleanUtr)) {
      throw new BadRequestException('Enter a valid UPI Transaction ID / UTR (8–22 characters).');
    }

    const order = await this.prisma.order.findUnique({ where: { id: input.orderId } });
    if (!order || order.userId !== input.auth.userId) {
      throw new NotFoundException('Order not found.');
    }

    if (
      order.status !== OrderStatus.PENDING_PAYMENT &&
      order.status !== OrderStatus.PAYMENT_REJECTED
    ) {
      throw new ConflictException('Payment proof cannot be submitted for this order status.');
    }

    const existingIdem = await this.prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existingIdem) {
      return { orderId: order.id, status: OrderStatus.VERIFICATION_PENDING, utrLast4: existingIdem.utrLast4 };
    }

    const utrHash = this.crypto.hmacIndex(cleanUtr);
    const reusedUtr = await this.prisma.payment.findUnique({ where: { utrHash } });
    if (reusedUtr) {
      throw new ConflictException('This UTR has already been submitted. Please check your bank statement.');
    }

    if (input.screenshotUploadId) {
      const up = await this.prisma.upload.findUnique({ where: { id: input.screenshotUploadId } });
      if (!up || up.ownerId !== input.auth.userId || up.deletedAt || up.scanStatus !== 'CLEAN') {
        throw new BadRequestException('Invalid screenshot upload.');
      }
    }

    const providerResult = await this.paymentProvider.initiateSubmission({
      orderId: order.id,
      amountPaise: order.totalPaise,
      utr: cleanUtr,
      screenshotUploadId: input.screenshotUploadId,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          orderId: order.id,
          idempotencyKey: input.idempotencyKey,
          amountPaise: order.totalPaise,
          provider: providerResult.provider,
          utrHash,
          utrEnc: this.crypto.encryptField(cleanUtr),
          utrLast4: cleanUtr.slice(-4),
          screenshotUploadId: input.screenshotUploadId ?? null,
          status: PaymentStatus.PENDING, // Never auto-mark paid
        },
      });

      if (input.screenshotUploadId) {
        await tx.upload.update({
          where: { id: input.screenshotUploadId },
          data: { orderId: order.id, expiresAt: null },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.VERIFICATION_PENDING, paymentExpiresAt: null },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.VERIFICATION_PENDING,
          actorId: input.auth.userId,
          note: `UTR submitted (ending ${cleanUtr.slice(-4)}) — awaiting bank verification.`,
        },
      });
    });

    return {
      orderId: order.id,
      status: OrderStatus.VERIFICATION_PENDING,
      customerLabel: ORDER_STATUS_CUSTOMER_LABELS[OrderStatus.VERIFICATION_PENDING],
      utrLast4: cleanUtr.slice(-4),
    };
  }

  async listCustomerOrders(auth: AuthSessionContext, page = 1, limit = 20) {
    const safeLimit = Math.min(50, Math.max(1, limit));
    const safePage = Math.max(1, page);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where: { userId: auth.userId },
        include: { items: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
      this.prisma.order.count({ where: { userId: auth.userId } }),
    ]);

    return {
      items: items.map((o) => this.formatCustomerOrder(o)),
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  async getOrderForActor(auth: AuthSessionContext, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found.');

    if (auth.role === UserRole.CUSTOMER && order.userId !== auth.userId) {
      // Return 404 (not 403) so IDs of other customers cannot be probed
      throw new NotFoundException('Order not found.');
    }

    return this.formatCustomerOrder(order);
  }

  async cancelOrder(auth: AuthSessionContext, orderId: string, reason?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order || (auth.role === UserRole.CUSTOMER && order.userId !== auth.userId)) {
      throw new NotFoundException('Order not found.');
    }

    if (!(CANCELLABLE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
      throw new ConflictException('Orders cannot be cancelled once crafting has begun.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.CANCELLED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          actorId: auth.userId,
          note: (reason || 'Cancelled before crafting').slice(0, 280),
        },
      });

      // Release reserved stock atomically
      const reservedMoves = await tx.stockMovement.findMany({
        where: { orderId: order.id, type: StockMovementType.RESERVE },
      });
      for (const mv of reservedMoves) {
        const qty = Math.abs(mv.delta);
        await tx.$executeRaw`
          UPDATE "inventory"
          SET "reserved_qty" = GREATEST(0, "reserved_qty" - ${qty}),
              "version" = "version" + 1,
              "updated_at" = NOW()
          WHERE "id" = ${mv.inventoryId}::uuid
        `;
        await tx.stockMovement.create({
          data: {
            inventoryId: mv.inventoryId,
            orderId: order.id,
            actorId: auth.userId,
            type: StockMovementType.RELEASE,
            delta: qty,
            reason: `Released on cancel of ${order.orderNumber}`,
          },
        });
      }
    });

    await this.audit.record({
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'order.cancelled',
      resourceType: 'order',
      resourceId: order.id,
      ipHash: auth.ipHash,
    });

    return { orderId: order.id, status: OrderStatus.CANCELLED };
  }

  assertValidTransition(from: OrderStatus, to: OrderStatus): void {
    const allowed = ALLOWED_ORDER_TRANSITIONS[from as unknown as keyof typeof ALLOWED_ORDER_TRANSITIONS] as
      | string[]
      | undefined;
    if (!allowed || !allowed.includes(to)) {
      throw new ConflictException(`Invalid status transition from ${from} to ${to}.`);
    }
  }

  formatCustomerOrder(order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    subtotalPaise: number;
    deliveryFeePaise: number;
    totalPaise: number;
    deliverySnapshotEnc: string;
    deliveryCity: string;
    deliveryState: string;
    deliveryPinCode: string;
    deliveryDate: Date;
    hidePriceFromRecipient: boolean;
    createdAt: Date;
    updatedAt: Date;
    items?: unknown[];
    statusHistory?: unknown[];
    payments?: { id: string; status: PaymentStatus; utrLast4: string; reviewReason: string | null; amountPaise: number }[];
  }) {
    let delivery: Record<string, unknown> = {};
    try {
      delivery = JSON.parse(this.crypto.decryptField(order.deliverySnapshotEnc)) as Record<string, unknown>;
    } catch {
      delivery = { recipientName: '[Unavailable]' };
    }
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      customerLabel: ORDER_STATUS_CUSTOMER_LABELS[order.status as unknown as keyof typeof ORDER_STATUS_CUSTOMER_LABELS],
      subtotalPaise: order.subtotalPaise,
      deliveryFeePaise: order.deliveryFeePaise,
      totalPaise: order.totalPaise,
      delivery: {
        ...delivery,
        city: order.deliveryCity,
        state: order.deliveryState,
        pinCode: order.deliveryPinCode,
        deliveryDate: order.deliveryDate.toISOString().slice(0, 10),
        hidePrice: order.hidePriceFromRecipient,
      },
      items: order.items ?? [],
      statusHistory: order.statusHistory ?? [],
      latestPayment: order.payments?.[0]
        ? {
            id: order.payments[0].id,
            status: order.payments[0].status,
            utrLast4: order.payments[0].utrLast4,
            amountPaise: order.payments[0].amountPaise,
            reviewReason: order.payments[0].reviewReason,
          }
        : null,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  }
}
