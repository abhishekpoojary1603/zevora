import { supabase } from '../lib/supabase';
import type { AddOnSnapshot, CartItem, CollectionId, Customisation, HamperTier } from '../types';
import { emitTopic } from './storage';

const GUEST_CART_KEY = 'zevora_guest_cart';
const BUY_NOW_KEY = 'zevora_buy_now_item';

function readPersist<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writePersist<T>(key: string, val: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function removePersist(key: string): void {
  try {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function getCartItems(): Promise<CartItem[]> {
  if (!supabase) return readPersist<CartItem[]>(GUEST_CART_KEY, []);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return readPersist<CartItem[]>(GUEST_CART_KEY, []);

  // Merge any guest cart items built prior to login into Supabase once
  const guest = readPersist<CartItem[]>(GUEST_CART_KEY, []);
  if (guest.length > 0) {
    removePersist(GUEST_CART_KEY);
    await syncGuestItemsToDb(user.id, guest);
  }

  const { data, error } = await supabase
    .from('cart_items')
    .select(`
      id,
      hamper_id,
      quantity,
      customisation,
      selected_addons,
      created_at,
      hampers (
        id,
        tier,
        name,
        price_paise,
        collections ( slug, name, image_path )
      )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return [];

  return (data ?? [])
    .map((row) => {
      const h = Array.isArray(row.hampers) ? row.hampers[0] : row.hampers;
      if (!h) return null;
      const col = Array.isArray(h.collections) ? h.collections[0] : h.collections;
      if (!col) return null;

      const addOns = (Array.isArray(row.selected_addons) ? row.selected_addons : []) as AddOnSnapshot[];
      const basePrice = Math.round(h.price_paise / 100);
      const addOnsTotal = addOns.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
      const tier = h.tier.toLowerCase() as HamperTier;

      return {
        id: row.id,
        collectionId: col.slug as CollectionId,
        collectionName: col.name,
        tier,
        hamperId: row.hamper_id,
        hamperName: `${col.name} — ${h.name}`,
        hamperImage: col.image_path,
        basePrice,
        addOnsTotal,
        unitPrice: basePrice + addOnsTotal,
        quantity: row.quantity,
        customisation: (row.customisation ?? { id: row.id, products: [] }) as Customisation,
        addOnSnapshots: addOns,
        createdAt: row.created_at,
      } satisfies CartItem;
    })
    .filter((x): x is CartItem => Boolean(x));
}

async function resolveHamperUuid(item: CartItem): Promise<string | null> {
  if (isUuid(item.hamperId)) return item.hamperId;
  if (!supabase) return null;
  const { data: col } = await supabase
    .from('collections')
    .select('id')
    .eq('slug', item.collectionId)
    .maybeSingle();
  if (!col) return null;
  const { data: h } = await supabase
    .from('hampers')
    .select('id')
    .eq('collection_id', col.id)
    .eq('tier', item.tier.toUpperCase())
    .maybeSingle();
  return h?.id ?? null;
}

async function syncGuestItemsToDb(userId: string, items: CartItem[]): Promise<void> {
  if (!supabase) return;
  for (const item of items) {
    const hamperId = await resolveHamperUuid(item);
    if (!hamperId) continue;
    await supabase.from('cart_items').insert({
      user_id: userId,
      hamper_id: hamperId,
      quantity: Math.max(1, Math.min(20, item.quantity)),
      customisation: item.customisation,
      selected_addons: item.addOnSnapshots,
    });
  }
}

export async function addCartItemToBackend(item: CartItem): Promise<CartItem[]> {
  if (!supabase) {
    const next = [item, ...readPersist<CartItem[]>(GUEST_CART_KEY, [])];
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const next = [item, ...readPersist<CartItem[]>(GUEST_CART_KEY, [])];
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }

  const hamperId = await resolveHamperUuid(item);
  if (!hamperId) throw new Error('Selected hamper could not be found.');
  const { error } = await supabase.from('cart_items').insert({
    user_id: user.id,
    hamper_id: hamperId,
    quantity: Math.max(1, Math.min(20, item.quantity)),
    customisation: item.customisation,
    selected_addons: item.addOnSnapshots,
  });
  if (error) throw new Error(error.message);
  emitTopic('cart');
  return getCartItems();
}

export async function updateCartItemInBackend(itemId: string, patch: { quantity?: number; customisation?: Customisation; addOnSnapshots?: AddOnSnapshot[] }): Promise<CartItem[]> {
  if (!supabase) {
    const next = readPersist<CartItem[]>(GUEST_CART_KEY, []).map((i) =>
      i.id === itemId ? { ...i, ...patch } : i
    );
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const next = readPersist<CartItem[]>(GUEST_CART_KEY, []).map((i) =>
      i.id === itemId ? { ...i, ...patch } : i
    );
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }

  const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.quantity !== undefined) dbPatch.quantity = Math.max(1, Math.min(20, patch.quantity));
  if (patch.customisation !== undefined) dbPatch.customisation = patch.customisation;
  if (patch.addOnSnapshots !== undefined) dbPatch.selected_addons = patch.addOnSnapshots;

  const { error } = await supabase.from('cart_items').update(dbPatch).eq('id', itemId).eq('user_id', user.id);
  if (error) throw new Error(error.message);
  emitTopic('cart');
  return getCartItems();
}

export async function removeCartItemFromBackend(itemId: string): Promise<CartItem[]> {
  if (!supabase) {
    const next = readPersist<CartItem[]>(GUEST_CART_KEY, []).filter((i) => i.id !== itemId);
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const next = readPersist<CartItem[]>(GUEST_CART_KEY, []).filter((i) => i.id !== itemId);
    writePersist(GUEST_CART_KEY, next);
    emitTopic('cart');
    return next;
  }
  const { error } = await supabase.from('cart_items').delete().eq('id', itemId).eq('user_id', user.id);
  if (error) throw new Error(error.message);
  emitTopic('cart');
  return getCartItems();
}

export async function clearCartInBackend(): Promise<void> {
  removePersist(GUEST_CART_KEY);
  if (supabase) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase.from('cart_items').delete().eq('user_id', user.id);
    }
  }
  emitTopic('cart');
}

export async function saveCartItems(items: CartItem[]): Promise<CartItem[]> {
  if (items.length === 0) {
    await clearCartInBackend();
    return [];
  }
  emitTopic('cart');
  return items;
}

export async function setBuyNowItem(item: CartItem | null): Promise<void> {
  if (item) {
    writePersist(BUY_NOW_KEY, item);
  } else {
    removePersist(BUY_NOW_KEY);
  }
}

export async function getBuyNowItem(): Promise<CartItem | null> {
  return readPersist<CartItem | null>(BUY_NOW_KEY, null);
}
