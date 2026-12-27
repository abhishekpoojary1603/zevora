import { PrismaClient, HamperTier } from '@prisma/client';
import { CATALOG_SEED } from '@zevora/shared';

const prisma = new PrismaClient();

const TIER_RANK: Record<HamperTier, number> = {
  MIN: 1,
  PREMIUM: 2,
  LUXURY: 3,
};

/**
 * Idempotent catalogue seed strictly derived from @zevora/shared CATALOG_SEED.
 * - All monetary values stored as INTEGER PAISE.
 * - NO default admin account or password (use cli/create-admin.ts in Phase 2).
 * - NO real customer personal data in dev/test seed.
 */
async function main() {
  console.log('Seeding Zevora catalogue (integer paise, UTC)...');

  // 1. Collections
  const collectionMap = new Map<string, string>();
  for (const col of CATALOG_SEED.collections) {
    const saved = await prisma.collection.upsert({
      where: { slug: col.slug },
      update: {
        name: col.name,
        tagline: col.tagline,
        description: col.description,
        imagePath: col.imagePath,
        floatDelay: col.floatDelay,
        floatDuration: col.floatDuration,
        moodConfig: col.moodConfig,
      },
      create: {
        slug: col.slug,
        name: col.name,
        tagline: col.tagline,
        description: col.description,
        imagePath: col.imagePath,
        floatDelay: col.floatDelay,
        floatDuration: col.floatDuration,
        moodConfig: col.moodConfig,
      },
    });
    collectionMap.set(col.slug, saved.id);
  }

  // 2. Hampers (4 collections × 3 tiers)
  const hamperRecords: { id: string; collectionSlug: string; tier: HamperTier }[] = [];
  for (const h of CATALOG_SEED.hampers) {
    const collectionId = collectionMap.get(h.collectionSlug);
    if (!collectionId) throw new Error(`Missing collection: ${h.collectionSlug}`);
    const saved = await prisma.hamper.upsert({
      where: { collectionId_tier: { collectionId, tier: h.tier as HamperTier } },
      update: {
        name: h.name,
        subtitle: h.subtitle,
        pricePaise: h.pricePaise,
        productCount: h.productCount,
        badge: h.badge ?? null,
        highlights: h.highlights,
      },
      create: {
        collectionId,
        tier: h.tier as HamperTier,
        name: h.name,
        subtitle: h.subtitle,
        pricePaise: h.pricePaise,
        productCount: h.productCount,
        badge: h.badge ?? null,
        highlights: h.highlights,
      },
    });
    hamperRecords.push({ id: saved.id, collectionSlug: h.collectionSlug, tier: saved.tier });
  }

  // 3. Products, customisation options, inventory, and cumulative hamper_products
  for (let i = 0; i < CATALOG_SEED.products.length; i++) {
    const p = CATALOG_SEED.products[i];
    const savedProduct = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        category: p.category,
        description: p.description,
        refPricePaise: p.refPricePaise,
        imagePath: p.imagePath,
        previewArea: p.previewArea,
      },
      create: {
        slug: p.slug,
        name: p.name,
        category: p.category,
        description: p.description,
        refPricePaise: p.refPricePaise,
        imagePath: p.imagePath,
        previewArea: p.previewArea,
      },
    });

    // Inventory (create only if absent so re-seeding never wipes live stock)
    await prisma.inventory.upsert({
      where: { productId: savedProduct.id },
      update: {},
      create: {
        productId: savedProduct.id,
        onHandQty: p.initialStock,
        reservedQty: 0,
        lowStockThreshold: p.lowStockThreshold,
      },
    });

    // Customisation options (idempotent replace-if-missing)
    const existingOpt = await prisma.customisationOption.findFirst({
      where: { productId: savedProduct.id },
    });
    if (!existingOpt) {
      await prisma.customisationOption.create({
        data: {
          productId: savedProduct.id,
          allowName: p.allowName,
          nameMaxLength: p.nameMaxLength,
          allowNote: p.allowNote,
          noteMaxLength: p.noteMaxLength,
          allowUpload: false,
          colorOptions: p.colorOptions as unknown as object,
        },
      });
    }

    // Link cumulatively: MIN items appear in MIN, PREMIUM & LUXURY; PREMIUM in PREMIUM & LUXURY; LUXURY in LUXURY.
    const matchingHampers = hamperRecords.filter(
      (h) =>
        h.collectionSlug === p.collectionSlug &&
        TIER_RANK[h.tier] >= TIER_RANK[p.introducedInTier as HamperTier]
    );
    for (const mh of matchingHampers) {
      await prisma.hamperProduct.upsert({
        where: { hamperId_productId: { hamperId: mh.id, productId: savedProduct.id } },
        update: { sortOrder: i },
        create: { hamperId: mh.id, productId: savedProduct.id, sortOrder: i },
      });
    }
  }

  // 4. Add-ons & collection eligibility rules
  for (const a of CATALOG_SEED.addons) {
    const savedAddOn = await prisma.addOn.upsert({
      where: { code: a.code },
      update: {
        name: a.name,
        tagline: a.tagline,
        description: a.description,
        pricePaise: a.pricePaise,
        sortOrder: a.sortOrder,
        imagePath: a.imagePath ?? null,
      },
      create: {
        code: a.code,
        name: a.name,
        tagline: a.tagline,
        description: a.description,
        pricePaise: a.pricePaise,
        sortOrder: a.sortOrder,
        imagePath: a.imagePath ?? null,
      },
    });

    const existingAddOnOpt = await prisma.customisationOption.findFirst({
      where: { addonId: savedAddOn.id },
    });
    if (!existingAddOnOpt) {
      await prisma.customisationOption.create({
        data: {
          addonId: savedAddOn.id,
          allowName: Boolean(a.allowName),
          nameMaxLength: a.nameMaxLength ?? 0,
          allowNote: false,
          noteMaxLength: 0,
          allowUpload: Boolean(a.allowUpload),
          colorOptions: (a.allowedColors ?? null) as unknown as object,
        },
      });
    }

    for (const colSlug of a.applicableCollections) {
      const collectionId = collectionMap.get(colSlug);
      if (!collectionId) continue;
      await prisma.addOnRule.upsert({
        where: { addonId_collectionId: { addonId: savedAddOn.id, collectionId } },
        update: {
          allowedVariants: (a.allowedVariants ?? null) as unknown as object,
          allowedCharacters: (a.allowedCharacters ?? null) as unknown as object,
          allowedColors: (a.allowedColors ?? null) as unknown as object,
          isActive: true,
        },
        create: {
          addonId: savedAddOn.id,
          collectionId,
          allowedVariants: (a.allowedVariants ?? null) as unknown as object,
          allowedCharacters: (a.allowedCharacters ?? null) as unknown as object,
          allowedColors: (a.allowedColors ?? null) as unknown as object,
        },
      });
    }
  }

  // 5. Default app_settings entry for Payment QR (not configured yet)
  await prisma.appSetting.upsert({
    where: { key: 'payment_qr' },
    update: {},
    create: {
      key: 'payment_qr',
      value: { uploadId: null, upiLabel: 'zevora.gifts@upi (placeholder)', version: 0 },
    },
  });

  console.log(
    `Seed complete: ${CATALOG_SEED.collections.length} collections, ${CATALOG_SEED.hampers.length} hampers, ${CATALOG_SEED.products.length} products, ${CATALOG_SEED.addons.length} add-ons.`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
