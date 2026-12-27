import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../common/prisma.service';
import { CryptoService } from '../../common/crypto.service';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CurrentUser, type AuthSessionContext } from '../auth/auth.decorators';

const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[+\d\s-]{10,16}$/),
  })
  .strict();

const addressSchema = z
  .object({
    label: z.string().trim().min(1).max(40),
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[+\d\s-]{10,16}$/),
    line1: z.string().trim().min(5).max(200),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pinCode: z.string().regex(/^\d{6}$/),
    isDefault: z.boolean().optional(),
  })
  .strict();

const cartItemSchema = z
  .object({
    hamperId: z.string().uuid(),
    quantity: z.number().int().min(1).max(20),
    customisation: z.record(z.unknown()),
    selectedAddons: z.array(z.record(z.unknown())).max(5),
  })
  .strict();

@Controller()
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService
  ) {}

  @Get('me/profile')
  async getProfile(@CurrentUser() auth: AuthSessionContext) {
    const user = await this.prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user) throw new NotFoundException('Account not found.');
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: this.crypto.decryptField(user.phoneEnc),
      role: user.role,
      emailVerified: Boolean(user.emailVerifiedAt),
    };
  }

  @Patch('me/profile')
  async updateProfile(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(profileSchema)) body: z.infer<typeof profileSchema>
  ) {
    const updated = await this.prisma.user.update({
      where: { id: auth.userId },
      data: {
        name: body.name,
        phoneEnc: this.crypto.encryptField(body.phone),
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: body.phone,
    };
  }

  @Get('me/addresses')
  async listAddresses(@CurrentUser() auth: AuthSessionContext) {
    const list = await this.prisma.address.findMany({
      where: { userId: auth.userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return list.map((a) => ({
      id: a.id,
      label: a.label,
      recipientName: this.crypto.decryptField(a.recipientNameEnc),
      phone: this.crypto.decryptField(a.phoneEnc),
      line1: this.crypto.decryptField(a.line1Enc),
      line2: a.line2Enc ? this.crypto.decryptField(a.line2Enc) : '',
      city: a.city,
      state: a.state,
      pinCode: a.pinCode,
      isDefault: a.isDefault,
    }));
  }

  @Post('me/addresses')
  async createAddress(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(addressSchema)) body: z.infer<typeof addressSchema>
  ) {
    const addr = await this.prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.address.updateMany({ where: { userId: auth.userId }, data: { isDefault: false } });
      }
      return tx.address.create({
        data: {
          userId: auth.userId,
          label: body.label,
          recipientNameEnc: this.crypto.encryptField(body.recipientName),
          phoneEnc: this.crypto.encryptField(body.phone),
          line1Enc: this.crypto.encryptField(body.line1),
          line2Enc: body.line2 ? this.crypto.encryptField(body.line2) : null,
          city: body.city,
          state: body.state,
          pinCode: body.pinCode,
          isDefault: Boolean(body.isDefault),
        },
      });
    });
    return { id: addr.id, ...body };
  }

  @Delete('me/addresses/:id')
  async deleteAddress(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    const addr = await this.prisma.address.findUnique({ where: { id } });
    if (!addr || addr.userId !== auth.userId) {
      throw new NotFoundException('Address not found.');
    }
    await this.prisma.address.delete({ where: { id: addr.id } });
    return { message: 'Address deleted.' };
  }

  // Cart (persisted per authenticated user)
  @Get('cart/items')
  async getCart(@CurrentUser() auth: AuthSessionContext) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId: auth.userId },
      include: {
        items: {
          include: { hamper: { include: { collection: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    return { items: cart?.items ?? [] };
  }

  @Post('cart/items')
  async addCartItem(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(cartItemSchema)) body: z.infer<typeof cartItemSchema>
  ) {
    const hamper = await this.prisma.hamper.findUnique({ where: { id: body.hamperId } });
    if (!hamper || !hamper.isActive) throw new BadRequestException('Hamper not available.');

    const cart = await this.prisma.cart.upsert({
      where: { userId: auth.userId },
      update: {},
      create: { userId: auth.userId },
    });
    return this.prisma.cartItem.create({
      data: {
        cartId: cart.id,
        hamperId: body.hamperId,
        quantity: body.quantity,
        customisation: body.customisation as object,
        selectedAddons: body.selectedAddons as object[],
      },
    });
  }

  @Delete('cart/items/:id')
  async removeCartItem(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id },
      include: { cart: true },
    });
    if (!item || item.cart.userId !== auth.userId) {
      throw new NotFoundException('Cart item not found.');
    }
    await this.prisma.cartItem.delete({ where: { id: item.id } });
    return { message: 'Removed from cart.' };
  }

  // Wishlist
  @Get('wishlist')
  async getWishlist(@CurrentUser() auth: AuthSessionContext) {
    return this.prisma.wishlist.findMany({
      where: { userId: auth.userId },
      include: { hamper: { include: { collection: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('wishlist')
  async addWishlist(
    @CurrentUser() auth: AuthSessionContext,
    @Body(new ZodValidationPipe(z.object({ hamperId: z.string().uuid() }).strict()))
    body: { hamperId: string }
  ) {
    return this.prisma.wishlist.upsert({
      where: { userId_hamperId: { userId: auth.userId, hamperId: body.hamperId } },
      update: {},
      create: { userId: auth.userId, hamperId: body.hamperId },
    });
  }

  @Delete('wishlist/:hamperId')
  async removeWishlist(
    @CurrentUser() auth: AuthSessionContext,
    @Param('hamperId') hamperId: string
  ) {
    await this.prisma.wishlist.deleteMany({
      where: { userId: auth.userId, hamperId },
    });
    return { message: 'Removed from wishlist.' };
  }
}
