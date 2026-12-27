/**
 * Retention & Expiry Maintenance Job (run via BullMQ/cron worker).
 * Strictly driven by apps/api/src/config/retention.config.ts.
 */
import { OrderStatus, StockMovementType } from '@prisma/client';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaService } from '../../common/prisma.service';
import { logSecurityEvent } from '../../common/logger';
import { RETENTION_CONFIG } from '../../config/retention.config';

export async function runRetentionMaintenance(prisma: PrismaService, s3: S3Client, bucket: string) {
  const now = new Date();

  // 1. Auto-cancel expired PENDING_PAYMENT orders and release reserved stock
  const expiredOrders = await prisma.order.findMany({
    where: {
      status: OrderStatus.PENDING_PAYMENT,
      paymentExpiresAt: { lt: now },
    },
    select: { id: true, orderNumber: true },
  });

  for (const ord of expiredOrders) {
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: ord.id },
        data: { status: OrderStatus.CANCELLED },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: ord.id,
          fromStatus: OrderStatus.PENDING_PAYMENT,
          toStatus: OrderStatus.CANCELLED,
          note: 'Auto-cancelled after unpaid order expiry window.',
        },
      });
      const reserved = await tx.stockMovement.findMany({
        where: { orderId: ord.id, type: StockMovementType.RESERVE },
      });
      for (const mv of reserved) {
        const qty = Math.abs(mv.delta);
        await tx.$executeRaw`
          UPDATE "inventory"
          SET "reserved_qty" = GREATEST(0, "reserved_qty" - ${qty}),
              "version" = "version" + 1
          WHERE "id" = ${mv.inventoryId}::uuid
        `;
        await tx.stockMovement.create({
          data: {
            inventoryId: mv.inventoryId,
            orderId: ord.id,
            type: StockMovementType.RELEASE,
            delta: qty,
            reason: `Auto-released on expiry of ${ord.orderNumber}`,
          },
        });
      }
    });
  }

  // 2. Purge unused uploads older than 24 hours
  const unusedUploads = await prisma.upload.findMany({
    where: {
      deletedAt: null,
      orderId: null,
      purpose: { not: 'QR_CONFIG' },
      expiresAt: { lt: now },
    },
  });

  for (const up of unusedUploads) {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: up.storageKey })).catch(() => undefined);
    await prisma.upload.update({ where: { id: up.id }, data: { deletedAt: now } });
  }

  // 3. Purge order-linked customer photos after configured post-delivery retention period
  const cutoff = new Date(
    now.getTime() - RETENTION_CONFIG.orderPhotosAfterDeliveryDays * 86_400_000
  );
  const agedPhotos = await prisma.upload.findMany({
    where: {
      deletedAt: null,
      purpose: { in: ['RESIN_ART', 'PAYMENT_SCREENSHOT', 'FEEDBACK_PHOTO'] },
      order: { deliveredAt: { lt: cutoff } },
    },
  });

  for (const photo of agedPhotos) {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: photo.storageKey })).catch(() => undefined);
    await prisma.upload.update({ where: { id: photo.id }, data: { deletedAt: now } });
  }

  // Security/audit logs are NEVER deleted under 365 days (trigger also enforces append-only).
  logSecurityEvent('info', 'retention_maintenance_completed', {
    expiredOrdersCancelled: expiredOrders.length,
    unusedUploadsPurged: unusedUploads.length,
    agedOrderPhotosPurged: agedPhotos.length,
    minAuditLogRetentionDays: RETENTION_CONFIG.securityAndAuditLogsDays,
  });
}
