import { ADD_ONS as ADDON_DEFAULTS, COLLECTIONS as COLLECTION_DEFAULTS } from '../data/catalog';
import { requireSupabaseClient } from '../lib/supabase';
import type {
  AddOn,
  AddOnType,
  Collection,
  CollectionId,
  ColorOption,
  Hamper,
  HamperTier,
  Product,
} from '../types';
import { includesTier } from '../utils/pricing';
import { emitTopic } from './storage';

const TIER_ORDER: Record<HamperTier, number> = { min: 1, premium: 2, luxury: 3 };
const DB_CODE_TO_TYPE: Record<string, AddOnType> = {
  RESIN_ART: 'resin-art',
  MYSTERY_BOX: 'mystery-box',
  DOLL: 'doll',
};

const COLLECTION_MOOD_MAP = new Map(COLLECTION_DEFAULTS.map((c) => [c.id, c.mood]));
const ADDON_DEFAULT_MAP = new Map(ADDON_DEFAULTS.map((a) => [a.type, a]));

export async function getCollections(): Promise<Collection[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('collections')
    .select('id, slug, name, tagline, description, image_path, float_delay, float_duration, mood_config, is_active')
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const slug = row.slug as CollectionId;
    const baseMood = COLLECTION_MOOD_MAP.get(slug) ?? COLLECTION_DEFAULTS[0].mood;
    const dbMood = (row.mood_config ?? {}) as Partial<Collection['mood']>;
    return {
      id: slug,
      name: row.name,
      tagline: row.tagline,
      description: row.description,
      image: row.image_path,
      floatDelay: Number(row.float_delay ?? 0),
      floatDuration: Number(row.float_duration ?? 5.5),
      mood: { ...baseMood, ...dbMood },
    };
  });
}

export async function getCollectionById(id: string): Promise<Collection | undefined> {
  const list = await getCollections();
  return list.find((c) => c.id === id);
}

export async function getAllHampers(): Promise<Hamper[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('hampers')
    .select('id, tier, name, subtitle, price_paise, product_count, badge, highlights, is_active, collections!inner(slug)')
    .eq('is_active', true)
    .order('price_paise', { ascending: true });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const col = Array.isArray(row.collections) ? row.collections[0] : row.collections;
    const slug = (col?.slug ?? 'gentlemans-affair') as CollectionId;
    const tier = row.tier.toLowerCase() as HamperTier;
    return {
      id: row.id,
      collectionId: slug,
      tier,
      name: row.name,
      subtitle: row.subtitle,
      price: Math.round(row.price_paise / 100),
      productCount: row.product_count,
      badge: row.badge ?? undefined,
      highlights: Array.isArray(row.highlights) ? (row.highlights as string[]) : [],
    };
  });
}

export async function getHampersByCollection(collectionId: CollectionId): Promise<Hamper[]> {
  const all = await getAllHampers();
  return all
    .filter((h) => h.collectionId === collectionId)
    .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
}

export async function updateHamperPrice(hamperId: string, newPrice: number): Promise<Hamper> {
  const sb = requireSupabaseClient();
  const paise = Math.max(0, Math.round(newPrice * 100));
  const { error } = await sb
    .from('hampers')
    .update({ price_paise: paise, updated_at: new Date().toISOString() })
    .eq('id', hamperId);
  if (error) throw new Error(error.message);
  emitTopic('catalog');
  const all = await getAllHampers();
  const updated = all.find((h) => h.id === hamperId);
  if (!updated) throw new Error('Hamper not found after update');
  return updated;
}

export async function getAllProducts(): Promise<Product[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('products')
    .select(`
      id,
      slug,
      name,
      category,
      description,
      ref_price_paise,
      image_path,
      preview_area,
      allow_name,
      name_max_length,
      allow_note,
      note_max_length,
      color_options,
      is_active,
      created_at,
      inventory ( on_hand_qty, reserved_qty, low_stock_threshold ),
      hamper_products (
        sort_order,
        hampers (
          tier,
          collections ( slug )
        )
      )
    `)
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const inv = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;
    const links = Array.isArray(row.hamper_products) ? row.hamper_products : [];

    let collectionId: CollectionId = 'gentlemans-affair';
    let lowestTier: HamperTier = 'luxury';
    let hasLink = false;

    for (const link of links) {
      const h = Array.isArray(link.hampers) ? link.hampers[0] : link.hampers;
      if (!h) continue;
      const col = Array.isArray(h.collections) ? h.collections[0] : h.collections;
      if (col?.slug) collectionId = col.slug as CollectionId;
      const t = h.tier.toLowerCase() as HamperTier;
      if (!hasLink || TIER_ORDER[t] < TIER_ORDER[lowestTier]) {
        lowestTier = t;
        hasLink = true;
      }
    }

    const onHand = inv?.on_hand_qty ?? 0;
    const reserved = inv?.reserved_qty ?? 0;
    const available = Math.max(0, onHand - reserved);

    return {
      id: row.id,
      collectionId,
      introducedInTier: lowestTier,
      name: row.name,
      category: row.category,
      description: row.description,
      price: Math.round(row.ref_price_paise / 100),
      image: row.image_path,
      stock: available,
      lowStockThreshold: inv?.low_stock_threshold ?? 5,
      allowName: row.allow_name,
      nameMaxLength: row.name_max_length,
      allowNote: row.allow_note,
      noteMaxLength: row.note_max_length,
      colorOptions: Array.isArray(row.color_options) ? (row.color_options as ColorOption[]) : [],
      previewArea: (row.preview_area as Product['previewArea']) || 'center',
      isActive: row.is_active,
      createdAt: row.created_at,
    };
  });
}

export async function getProductsForHamper(
  collectionId: CollectionId,
  tier: HamperTier
): Promise<Product[]> {
  const all = await getAllProducts();
  return all
    .filter(
      (p) =>
        p.isActive &&
        p.collectionId === collectionId &&
        includesTier(p.introducedInTier, tier)
    )
    .sort((a, b) => TIER_ORDER[a.introducedInTier] - TIER_ORDER[b.introducedInTier]);
}

export async function getAllAddOns(): Promise<AddOn[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('addons')
    .select(`
      id,
      code,
      name,
      tagline,
      description,
      price_paise,
      sort_order,
      image_path,
      addon_rules (
        is_active,
        allowed_variants,
        allowed_characters,
        allowed_colors,
        collections ( slug )
      )
    `)
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const type = DB_CODE_TO_TYPE[row.code] ?? 'resin-art';
    const base = ADDON_DEFAULT_MAP.get(type);
    const rules = (Array.isArray(row.addon_rules) ? row.addon_rules : []).filter((r) => r.is_active);
    const applicableCollections = rules
      .map((r) => {
        const col = Array.isArray(r.collections) ? r.collections[0] : r.collections;
        return col?.slug as CollectionId | undefined;
      })
      .filter((s): s is CollectionId => Boolean(s));

    const firstRule = rules[0];
    const dbColors = Array.isArray(firstRule?.allowed_colors)
      ? (firstRule.allowed_colors as ColorOption[])
      : undefined;

    return {
      id: row.id,
      type,
      name: row.name,
      tagline: row.tagline,
      description: row.description,
      price: Math.round(row.price_paise / 100),
      applicableCollections,
      sortOrder: row.sort_order,
      image: row.image_path ?? base?.image,
      variants: base?.variants,
      colors: dbColors ?? base?.colors,
      characters: base?.characters,
    };
  });
}

export async function getAddOnsForCollection(collectionId: CollectionId): Promise<AddOn[]> {
  const all = await getAllAddOns();
  return all
    .filter((a) => a.applicableCollections.includes(collectionId))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createProduct(
  input: Omit<Product, 'id' | 'createdAt'>
): Promise<Product> {
  const sb = requireSupabaseClient();
  const slug = `${input.collectionId.slice(0, 2)}-${input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

  const { data: prod, error: prodErr } = await sb
    .from('products')
    .insert({
      slug,
      name: input.name.trim(),
      category: input.category.trim(),
      description: input.description.trim(),
      ref_price_paise: Math.max(0, Math.round(input.price * 100)),
      image_path: input.image.trim() || '/assets/logo.jpeg',
      preview_area: input.previewArea || 'center',
      allow_name: input.allowName,
      name_max_length: input.nameMaxLength,
      allow_note: input.allowNote,
      note_max_length: input.noteMaxLength,
      color_options: input.colorOptions,
      is_active: true,
    })
    .select('id')
    .single();
  if (prodErr || !prod) throw new Error(prodErr?.message || 'Could not create product.');

  const { error: invErr } = await sb.from('inventory').insert({
    product_id: prod.id,
    on_hand_qty: Math.max(0, Math.round(input.stock)),
    reserved_qty: 0,
    low_stock_threshold: Math.max(1, Math.round(input.lowStockThreshold)),
  });
  if (invErr) throw new Error(invErr.message);

  // Link to introducedInTier and all higher tiers inside the collection
  const { data: col } = await sb
    .from('collections')
    .select('id')
    .eq('slug', input.collectionId)
    .single();
  if (col) {
    const eligibleTiers =
      input.introducedInTier === 'min'
        ? ['MIN', 'PREMIUM', 'LUXURY']
        : input.introducedInTier === 'premium'
        ? ['PREMIUM', 'LUXURY']
        : ['LUXURY'];
    const { data: hampers } = await sb
      .from('hampers')
      .select('id')
      .eq('collection_id', col.id)
      .in('tier', eligibleTiers);
    if (hampers && hampers.length > 0) {
      await sb.from('hamper_products').insert(
        hampers.map((h, i) => ({
          hamper_id: h.id,
          product_id: prod.id,
          sort_order: 50 + i,
        }))
      );
    }
  }

  emitTopic('catalog');
  const all = await getAllProducts();
  const created = all.find((p) => p.id === prod.id);
  if (!created) throw new Error('Created product could not be reloaded.');
  return created;
}

export async function updateProduct(
  productId: string,
  patch: Partial<Omit<Product, 'id' | 'createdAt'>>
): Promise<Product> {
  const sb = requireSupabaseClient();
  const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) dbPatch.name = patch.name.trim();
  if (patch.category !== undefined) dbPatch.category = patch.category.trim();
  if (patch.description !== undefined) dbPatch.description = patch.description.trim();
  if (patch.price !== undefined) dbPatch.ref_price_paise = Math.max(0, Math.round(patch.price * 100));
  if (patch.image !== undefined) dbPatch.image_path = patch.image;
  if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
  if (patch.colorOptions !== undefined) dbPatch.color_options = patch.colorOptions;

  const { error } = await sb.from('products').update(dbPatch).eq('id', productId);
  if (error) throw new Error(error.message);

  if (patch.stock !== undefined) {
    await updateProductStock(productId, patch.stock);
  } else {
    emitTopic('catalog');
  }

  const all = await getAllProducts();
  const updated = all.find((p) => p.id === productId);
  if (!updated) throw new Error('Product not found after update.');
  return updated;
}

export async function deleteProduct(productId: string): Promise<void> {
  const sb = requireSupabaseClient();
  // Soft-delete preserves historical hamper_products references safely
  const { error } = await sb
    .from('products')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', productId);
  if (error) throw new Error(error.message);
  emitTopic('catalog');
}

export async function updateProductStock(productId: string, stock: number): Promise<Product> {
  const sb = requireSupabaseClient();
  const safe = Math.max(0, Math.round(stock));
  const { error } = await sb.rpc('admin_adjust_stock', {
    p_product_id: productId,
    p_new_on_hand: safe,
    p_reason: 'Updated from Admin Studio',
  });
  if (error) throw new Error(error.message);
  emitTopic('catalog');
  const all = await getAllProducts();
  const updated = all.find((p) => p.id === productId);
  if (!updated) throw new Error('Product not found after stock update.');
  return updated;
}
