import { Injectable, NotFoundException } from '@nestjs/common';
import { HamperTier } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getCollections() {
    const cols = await this.prisma.collection.findMany({
      where: { isActive: true },
      include: {
        hampers: {
          where: { isActive: true },
          orderBy: { pricePaise: 'asc' },
          select: { id: true, tier: true, pricePaise: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return cols.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      imagePath: c.imagePath,
      floatDelay: c.floatDelay,
      floatDuration: c.floatDuration,
      moodConfig: c.moodConfig,
      startingPricePaise: c.hampers[0]?.pricePaise ?? 0,
    }));
  }

  async getHampersByCollectionSlug(slug: string) {
    const col = await this.prisma.collection.findUnique({ where: { slug } });
    if (!col || !col.isActive) throw new NotFoundException('Collection not found.');
    const hampers = await this.prisma.hamper.findMany({
      where: { collectionId: col.id, isActive: true },
      orderBy: { pricePaise: 'asc' },
    });
    return {
      collection: {
        id: col.id,
        slug: col.slug,
        name: col.name,
        tagline: col.tagline,
        description: col.description,
        imagePath: col.imagePath,
        moodConfig: col.moodConfig,
      },
      hampers: hampers.map((h) => ({
        id: h.id,
        tier: h.tier,
        name: h.name,
        subtitle: h.subtitle,
        pricePaise: h.pricePaise,
        productCount: h.productCount,
        badge: h.badge,
        highlights: h.highlights,
      })),
    };
  }

  async getHamperDetail(slug: string, tierParam: string) {
    const tier = tierParam.toUpperCase() as HamperTier;
    if (!['MIN', 'PREMIUM', 'LUXURY'].includes(tier)) {
      throw new NotFoundException('Hamper tier not found.');
    }

    const col = await this.prisma.collection.findUnique({ where: { slug } });
    if (!col || !col.isActive) throw new NotFoundException('Collection not found.');

    const hamper = await this.prisma.hamper.findUnique({
      where: { collectionId_tier: { collectionId: col.id, tier } },
      include: {
        hamperProducts: {
          orderBy: { sortOrder: 'asc' },
          include: {
            product: {
              include: {
                customisationOptions: true,
                inventory: {
                  select: { onHandQty: true, reservedQty: true, lowStockThreshold: true },
                },
              },
            },
          },
        },
      },
    });
    if (!hamper || !hamper.isActive) throw new NotFoundException('Hamper not found.');

    const rules = await this.prisma.addOnRule.findMany({
      where: { collectionId: col.id, isActive: true, addon: { isActive: true } },
      include: {
        addon: {
          include: { customisationOptions: true },
        },
      },
      orderBy: { addon: { sortOrder: 'asc' } },
    });

    return {
      collection: {
        id: col.id,
        slug: col.slug,
        name: col.name,
        tagline: col.tagline,
        imagePath: col.imagePath,
        moodConfig: col.moodConfig,
      },
      hamper: {
        id: hamper.id,
        tier: hamper.tier,
        name: hamper.name,
        subtitle: hamper.subtitle,
        pricePaise: hamper.pricePaise,
        productCount: hamper.productCount,
        badge: hamper.badge,
        highlights: hamper.highlights,
      },
      products: hamper.hamperProducts
        .filter((hp) => hp.product.isActive)
        .map((hp) => {
          const p = hp.product;
          const opt = p.customisationOptions[0];
          const available = p.inventory
            ? Math.max(0, p.inventory.onHandQty - p.inventory.reservedQty)
            : 0;
          return {
            id: p.id,
            slug: p.slug,
            name: p.name,
            category: p.category,
            description: p.description,
            imagePath: p.imagePath,
            previewArea: p.previewArea,
            availableQty: available,
            lowStock: p.inventory ? available <= p.inventory.lowStockThreshold : false,
            customisation: opt
              ? {
                  allowName: opt.allowName,
                  nameMaxLength: opt.nameMaxLength,
                  allowNote: opt.allowNote,
                  noteMaxLength: opt.noteMaxLength,
                  colorOptions: opt.colorOptions ?? [],
                }
              : null,
          };
        }),
      addons: rules.map((r) => ({
        id: r.addon.id,
        code: r.addon.code,
        name: r.addon.name,
        tagline: r.addon.tagline,
        description: r.addon.description,
        pricePaise: r.addon.pricePaise,
        sortOrder: r.addon.sortOrder,
        imagePath: r.addon.imagePath,
        allowedVariants: r.allowedVariants,
        allowedCharacters: r.allowedCharacters,
        allowedColors: r.allowedColors,
        allowName: r.addon.customisationOptions[0]?.allowName ?? false,
        nameMaxLength: r.addon.customisationOptions[0]?.nameMaxLength ?? 0,
        allowUpload: r.addon.customisationOptions[0]?.allowUpload ?? false,
      })),
    };
  }

  async getPaymentQrConfig() {
    const setting = await this.prisma.appSetting.findUnique({
      where: { key: 'payment_qr' },
    });
    const val = (setting?.value as { uploadId?: string | null; upiLabel?: string; version?: number }) ?? {};
    return {
      configured: Boolean(val.uploadId),
      uploadId: val.uploadId ?? null,
      upiLabel: val.upiLabel ?? 'zevora.gifts@upi (placeholder)',
      version: val.version ?? 0,
    };
  }
}
