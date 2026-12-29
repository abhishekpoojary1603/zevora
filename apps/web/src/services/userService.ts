import { requireSupabaseClient, supabase } from '../lib/supabase';
import type { CollectionId, HamperTier, User, WishlistItem } from '../types';
import { emitTopic } from './storage';

export async function getAllUsers(): Promise<User[]> {
  const sb = requireSupabaseClient();
  const [profilesRes, addressesRes] = await Promise.all([
    sb
      .from('profiles')
      .select('id, name, email, phone, role, status, created_at')
      .order('created_at', { ascending: false }),
    sb
      .from('addresses')
      .select('id, user_id, label, recipient_name, phone, line1, line2, city, state, pin_code, is_default'),
  ]);
  if (profilesRes.error) throw new Error(profilesRes.error.message);

  const addrByUser = new Map<string, User['addresses']>();
  for (const a of addressesRes.data ?? []) {
    const list = addrByUser.get(a.user_id) ?? [];
    list.push({
      id: a.id,
      label: a.label,
      recipientName: a.recipient_name,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2 ?? undefined,
      city: a.city,
      state: a.state,
      pinCode: a.pin_code,
      isDefault: a.is_default,
    });
    addrByUser.set(a.user_id, list);
  }

  return (profilesRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    phone: p.phone,
    role: p.role === 'ADMIN' || p.role === 'STAFF' ? 'admin' : 'customer',
    passwordHash: '',
    addresses: addrByUser.get(p.id) ?? [],
    isBlocked: p.status !== 'ACTIVE',
    createdAt: p.created_at,
  }));
}

export async function toggleUserBlocked(userId: string): Promise<User> {
  const sb = requireSupabaseClient();
  const { data: current, error: fetchErr } = await sb
    .from('profiles')
    .select('id, status, role')
    .eq('id', userId)
    .single();
  if (fetchErr || !current) throw new Error('User not found.');
  if (current.role === 'ADMIN') throw new Error('Admin accounts cannot be blocked.');

  const nextStatus = current.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
  const { error } = await sb.rpc('admin_set_user_status', {
    p_user_id: userId,
    p_status: nextStatus,
  });
  if (error) throw new Error(error.message);

  const all = await getAllUsers();
  const updated = all.find((u) => u.id === userId);
  if (!updated) throw new Error('User could not be reloaded.');
  emitTopic('users');
  emitTopic('auth');
  return updated;
}

export async function getWishlist(): Promise<WishlistItem[]> {
  if (!supabase) return [];
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from('wishlists')
    .select(`
      id,
      hamper_id,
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
      const tier = h.tier.toLowerCase() as HamperTier;
      return {
        id: `${col.slug}-${tier}`,
        collectionId: col.slug as CollectionId,
        tier,
        hamperName: `${col.name} — ${h.name}`,
        price: Math.round(h.price_paise / 100),
        image: col.image_path,
        addedAt: row.created_at,
      } satisfies WishlistItem;
    })
    .filter((x): x is WishlistItem => Boolean(x));
}

export async function toggleWishlistItemInDb(item: WishlistItem, add: boolean): Promise<void> {
  if (!supabase) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data: col } = await supabase
    .from('collections')
    .select('id')
    .eq('slug', item.collectionId)
    .maybeSingle();
  if (!col) return;

  const { data: hamper } = await supabase
    .from('hampers')
    .select('id')
    .eq('collection_id', col.id)
    .eq('tier', item.tier.toUpperCase())
    .maybeSingle();
  if (!hamper) return;

  if (add) {
    await supabase
      .from('wishlists')
      .upsert({ user_id: user.id, hamper_id: hamper.id }, { onConflict: 'user_id,hamper_id' });
  } else {
    await supabase.from('wishlists').delete().eq('user_id', user.id).eq('hamper_id', hamper.id);
  }
  emitTopic('wishlist');
}

export async function saveWishlist(_items: WishlistItem[]): Promise<WishlistItem[]> {
  emitTopic('wishlist');
  return getWishlist();
}
