import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AddOnCode, FeedbackStage } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/prisma.service';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CurrentUser, type AuthSessionContext } from '../auth/auth.decorators';
import { OrdersService } from './orders.service';

const createOrderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            hamperId: z.string().uuid(),
            quantity: z.number().int().min(1).max(20),
            products: z
              .array(
                z
                  .object({
                    productId: z.string().uuid(),
                    nameText: z.string().max(40).optional(),
                    colorName: z.string().max(40).optional(),
                    note: z.string().max(240).optional(),
                  })
                  .strict()
              )
              .max(20),
            addons: z
              .array(
                z
                  .object({
                    code: z.nativeEnum(AddOnCode),
                    variant: z.string().max(30).optional(),
                    nameText: z.string().max(40).optional(),
                    colorName: z.string().max(40).optional(),
                    characterId: z.string().max(30).optional(),
                    photoUploadId: z.string().uuid().optional(),
                  })
                  .strict()
              )
              .max(5),
          })
          .strict()
      )
      .min(1)
      .max(10),
    delivery: z
      .object({
        recipientName: z.string().trim().min(2).max(120),
        phone: z.string().trim().regex(/^[+\d\s-]{10,16}$/),
        line1: z.string().trim().min(5).max(200),
        line2: z.string().trim().max(200).optional(),
        city: z.string().trim().min(2).max(80),
        state: z.string().trim().min(2).max(80),
        pinCode: z.string().regex(/^\d{6}$/),
        deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        giftMessage: z.string().max(240).optional(),
        hidePrice: z.boolean(),
      })
      .strict(),
  })
  .strict();

const paymentSchema = z
  .object({
    utr: z.string().trim().min(8).max(22),
    screenshotUploadId: z.string().uuid().optional(),
  })
  .strict();

const feedbackSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(2).max(600),
    stage: z.nativeEnum(FeedbackStage),
    photoUploadId: z.string().uuid().optional(),
  })
  .strict();

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService
  ) {}

  @Post()
  create(
    @CurrentUser() auth: AuthSessionContext,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body(new ZodValidationPipe(createOrderSchema)) body: z.infer<typeof createOrderSchema>
  ) {
    return this.orders.createOrder({
      auth,
      idempotencyKey,
      items: body.items,
      delivery: body.delivery,
    });
  }

  @Get()
  list(
    @CurrentUser() auth: AuthSessionContext,
    @Query('page') page = '1',
    @Query('limit') limit = '20'
  ) {
    return this.orders.listCustomerOrders(auth, Number(page) || 1, Number(limit) || 20);
  }

  @Get(':id')
  getOne(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    return this.orders.getOrderForActor(auth, id);
  }

  @Post(':id/payment')
  submitPayment(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body(new ZodValidationPipe(paymentSchema)) body: z.infer<typeof paymentSchema>
  ) {
    if (!idempotencyKey || idempotencyKey.length < 8) {
      throw new BadRequestException('Idempotency-Key header is required.');
    }
    return this.orders.submitPayment({
      auth,
      orderId,
      idempotencyKey,
      utr: body.utr,
      screenshotUploadId: body.screenshotUploadId,
    });
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Body() body: { reason?: string }
  ) {
    return this.orders.cancelOrder(auth, orderId, body?.reason);
  }

  @Post(':id/feedback')
  async submitFeedback(
    @CurrentUser() auth: AuthSessionContext,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(feedbackSchema)) body: z.infer<typeof feedbackSchema>
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    // Only the customer who placed the order may submit feedback
    if (!order || order.userId !== auth.userId) {
      throw new NotFoundException('Order not found.');
    }
    if (body.photoUploadId) {
      const up = await this.prisma.upload.findUnique({ where: { id: body.photoUploadId } });
      if (!up || up.ownerId !== auth.userId || up.deletedAt || up.scanStatus !== 'CLEAN') {
        throw new BadRequestException('Invalid feedback photo upload.');
      }
      await this.prisma.upload.update({
        where: { id: up.id },
        data: { orderId: order.id, expiresAt: null },
      });
    }
    return this.prisma.feedback.create({
      data: {
        orderId: order.id,
        userId: auth.userId,
        rating: body.rating,
        comment: body.comment,
        stage: body.stage,
        photoUploadId: body.photoUploadId ?? null,
      },
    });
  }

  @Get(':id/feedback')
  async getFeedback(@CurrentUser() auth: AuthSessionContext, @Param('id') orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || (auth.role === 'CUSTOMER' && order.userId !== auth.userId)) {
      throw new NotFoundException('Order not found.');
    }
    return this.prisma.feedback.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: 'desc' },
    });
  }
}
