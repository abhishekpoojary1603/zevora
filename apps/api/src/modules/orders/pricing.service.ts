import { BadRequestException, Injectable } from '@nestjs/common';
import { AddOnCode } from '@prisma/client';
import { DELIVERY_PRICING } from '@zevora/shared';
import { PrismaService } from '../../common/prisma.service';

export interface SelectedAddOnInput {
  code: AddOnCode;
  variant?: string;
  nameText?: string;
  colorName?: string;
  characterId?: string;
  photoUploadId?: string;
}

export interface ProductCustomisationInput {
  productId: string;
  nameText?: string;
  colorName?: string;
  note?: string;
}

export interface ValidatedOrderLine {
  hamperId: string;
  collectionName: string;
  hamperName: string;
  tier: string;
  quantity: number;
  unitBasePaise: number;
  unitAddonsPaise: number;
  lineTotalPaise: number;
  productIdsToReserve: { productId: string; qty: number }[];
  customisationSnapshot: Record<string, unknown>;
  addonsSnapshot: Array<{ code: string; name: string; pricePaise: number; summary: string }>;
  uploadIdsToLink: string[];
}

/**
 * Authoritative server-side pricing & customisation validator.
 * Ignores ANY price/total sent by the browser.
 */
@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async validateAndPriceItems(
    userId: string,
    items: Array<{
      hamperId: string;
      quantity: number;
      products: ProductCustomisationInput[];
      addons: SelectedAddOnInput[];
    }>
  ): Promise<{
    lines: ValidatedOrderLine[];
    subtotalPaise: number;
    deliveryFeePaise: number;
    totalPaise: number;
  }> {
    if (items.length === 0) {
      throw new BadRequestException('Order must contain at least one hamper.');
    }

    const lines: ValidatedOrderLine[] = [];
    let subtotalPaise = 0;

    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new BadRequestException('Quantity must be an integer between 1 and 20.');
      }

      const hamper = await this.prisma.hamper.findUnique({
        where: { id: item.hamperId },
        include: {
          collection: true,
          hamperProducts: {
            include: { product: { include: { customisationOptions: true } } },
          },
        },
      });
      if (!hamper || !hamper.isActive || !hamper.collection.isActive) {
        throw new BadRequestException('Selected hamper is unavailable.');
      }

      const allowedProductMap = new Map(
        hamper.hamperProducts.map((hp) => [hp.product.id, hp.product])
      );

      // Validate product customisations against DB customisation_options
      const validatedProducts: Record<string, unknown>[] = [];
      for (const pc of item.products) {
        const product = allowedProductMap.get(pc.productId);
        if (!product) {
          throw new BadRequestException('One of the customised products does not belong to this hamper.');
        }
        const opt = product.customisationOptions[0];
        const nameText = (pc.nameText ?? '').trim();
        const note = (pc.note ?? '').trim();
        if (opt && nameText.length > opt.nameMaxLength) {
          throw new BadRequestException(`Name for ${product.name} exceeds ${opt.nameMaxLength} characters.`);
        }
        if (opt && note.length > opt.noteMaxLength) {
          throw new BadRequestException(`Note for ${product.name} exceeds ${opt.noteMaxLength} characters.`);
        }
        const colorOptions = Array.isArray(opt?.colorOptions)
          ? (opt.colorOptions as { name: string; hex: string }[])
          : [];
        if (pc.colorName && colorOptions.length > 0 && !colorOptions.some((c) => c.name === pc.colorName)) {
          throw new BadRequestException(`Invalid colour "${pc.colorName}" for ${product.name}.`);
        }
        validatedProducts.push({
          productId: product.id,
          productName: product.name,
          nameText,
          colorName: pc.colorName ?? colorOptions[0]?.name ?? null,
          note,
        });
      }

      // Validate add-on eligibility strictly against addon_rules for THIS collection
      let unitAddonsPaise = 0;
      const addonsSnapshot: ValidatedOrderLine['addonsSnapshot'] = [];
      const uploadIdsToLink: string[] = [];
      const seenCodes = new Set<AddOnCode>();

      for (const addonInput of item.addons) {
        if (seenCodes.has(addonInput.code)) {
          throw new BadRequestException(`Duplicate add-on ${addonInput.code} in the same hamper.`);
        }
        seenCodes.add(addonInput.code);

        const rule = await this.prisma.addOnRule.findFirst({
          where: {
            collectionId: hamper.collectionId,
            isActive: true,
            addon: { code: addonInput.code, isActive: true },
          },
          include: { addon: { include: { customisationOptions: true } } },
        });
        if (!rule) {
          throw new BadRequestException(
            `Add-on ${addonInput.code} is not allowed for collection "${hamper.collection.name}".`
          );
        }

        const opt = rule.addon.customisationOptions[0];
        const summaryParts: string[] = [];

        if (addonInput.code === AddOnCode.RESIN_ART) {
          const allowedVariants = Array.isArray(rule.allowedVariants)
            ? (rule.allowedVariants as { id: string }[])
            : [];
          const variant = addonInput.variant || 'frame';
          if (!allowedVariants.some((v) => v.id === variant)) {
            throw new BadRequestException('Invalid Resin Art variant.');
          }
          const nameText = (addonInput.nameText ?? '').trim();
          if (opt && nameText.length > opt.nameMaxLength) {
            throw new BadRequestException(`Resin Art name exceeds ${opt.nameMaxLength} characters.`);
          }
          const allowedColors = Array.isArray(rule.allowedColors)
            ? (rule.allowedColors as { name: string }[])
            : [];
          if (addonInput.colorName && !allowedColors.some((c) => c.name === addonInput.colorName)) {
            throw new BadRequestException('Invalid Resin Art colour.');
          }
          if (addonInput.photoUploadId) {
            const upload = await this.prisma.upload.findUnique({
              where: { id: addonInput.photoUploadId },
            });
            if (!upload || upload.ownerId !== userId || upload.deletedAt || upload.scanStatus !== 'CLEAN') {
              throw new BadRequestException('Invalid or unverified Resin Art photo upload.');
            }
            uploadIdsToLink.push(upload.id);
          }
          summaryParts.push(variant === 'frame' ? 'Frame' : 'Keychain');
          if (nameText) summaryParts.push(`"${nameText}"`);
          if (addonInput.colorName) summaryParts.push(addonInput.colorName);
        } else if (addonInput.code === AddOnCode.MYSTERY_BOX) {
          summaryParts.push('Sealed surprise — contents stay secret');
        } else if (addonInput.code === AddOnCode.DOLL) {
          const chars = Array.isArray(rule.allowedCharacters)
            ? (rule.allowedCharacters as { id: string; name: string }[])
            : [];
          const chosenChar = chars.find((c) => c.id === addonInput.characterId);
          if (!chosenChar) {
            throw new BadRequestException('Invalid Doll character selection.');
          }
          const colors = Array.isArray(rule.allowedColors)
            ? (rule.allowedColors as { name: string }[])
            : [];
          if (!addonInput.colorName || !colors.some((c) => c.name === addonInput.colorName)) {
            throw new BadRequestException('Invalid Doll dress colour.');
          }
          summaryParts.push(`${chosenChar.name} · ${addonInput.colorName}`);
        }

        unitAddonsPaise += rule.addon.pricePaise;
        addonsSnapshot.push({
          code: rule.addon.code,
          name: rule.addon.name,
          pricePaise: rule.addon.pricePaise,
          summary: summaryParts.join(' · '),
        });
      }

      const unitBasePaise = hamper.pricePaise;
      const lineTotalPaise = (unitBasePaise + unitAddonsPaise) * item.quantity;
      subtotalPaise += lineTotalPaise;

      lines.push({
        hamperId: hamper.id,
        collectionName: hamper.collection.name,
        hamperName: `${hamper.collection.name} — ${hamper.name}`,
        tier: hamper.tier,
        quantity: item.quantity,
        unitBasePaise,
        unitAddonsPaise,
        lineTotalPaise,
        productIdsToReserve: hamper.hamperProducts.map((hp) => ({
          productId: hp.productId,
          qty: item.quantity,
        })),
        customisationSnapshot: {
          products: validatedProducts,
          addons: item.addons,
        },
        addonsSnapshot,
        uploadIdsToLink,
      });
    }

    const deliveryFeePaise =
      subtotalPaise >= DELIVERY_PRICING.freeThresholdPaise ? 0 : DELIVERY_PRICING.standardFeePaise;
    return {
      lines,
      subtotalPaise,
      deliveryFeePaise,
      totalPaise: subtotalPaise + deliveryFeePaise,
    };
  }
}
