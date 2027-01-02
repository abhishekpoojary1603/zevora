import { requireSupabaseClient, supabase } from '../lib/supabase';
import type { Address, User } from '../types';
import { emitTopic } from './storage';

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';
  status: 'ACTIVE' | 'BLOCKED' | 'DELETED';
  created_at: string;
}

interface AddressRow {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pin_code: string;
  is_default: boolean;
}

function mapAddress(row: AddressRow): Address {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2 ?? undefined,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    isDefault: row.is_default,
  };
}

function mapUser(profile: ProfileRow, addresses: AddressRow[]): User {
  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    role: profile.role === 'ADMIN' || profile.role === 'STAFF' ? 'admin' : 'customer',
    passwordHash: '', // Never exposed or stored client-side
    addresses: addresses.map(mapAddress),
    isBlocked: profile.status !== 'ACTIVE',
    createdAt: profile.created_at,
  };
}

async function fetchUserBundle(userId: string): Promise<{ user: User; dbRole: ProfileRow['role']; status: ProfileRow['status'] } | null> {
  const sb = requireSupabaseClient();
  const [profRes, addrRes] = await Promise.all([
    sb
      .from('profiles')
      .select('id, name, email, phone, role, status, created_at')
      .eq('id', userId)
      .maybeSingle(),
    sb
      .from('addresses')
      .select('id, label, recipient_name, phone, line1, line2, city, state, pin_code, is_default')
      .eq('user_id', userId)
      .order('is_default', { ascending: false }),
  ]);

  if (profRes.error || !profRes.data) return null;
  const profile = profRes.data as ProfileRow;
  const addresses = (addrRes.data ?? []) as AddressRow[];
  return {
    user: mapUser(profile, addresses),
    dbRole: profile.role,
    status: profile.status,
  };
}

export function getPublicUser(user: User): User {
  return { ...user };
}

export async function getMfaStatus(): Promise<{
  hasVerifiedTotp: boolean;
  hasUnverifiedTotp: boolean;
  requiresMfaSetup: boolean;
  requiresMfaVerify: boolean;
  factorId?: string;
  unverifiedFactorId?: string;
}> {
  if (!supabase) {
    return {
      hasVerifiedTotp: false,
      hasUnverifiedTotp: false,
      requiresMfaSetup: false,
      requiresMfaVerify: false,
    };
  }
  const [{ data: aal }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const allTotp = (factors?.all ?? []).filter((f) => f.factor_type === 'totp');
  const verified = allTotp.filter((f) => f.status === 'verified');
  const unverified = allTotp.filter((f) => f.status === 'unverified');
  const latestUnverified = unverified.length > 0 ? unverified[unverified.length - 1] : undefined;
  if (verified.length === 0) {
    return {
      hasVerifiedTotp: false,
      hasUnverifiedTotp: Boolean(latestUnverified),
      requiresMfaSetup: true,
      requiresMfaVerify: false,
      unverifiedFactorId: latestUnverified?.id,
    };
  }
  return {
    hasVerifiedTotp: true,
    hasUnverifiedTotp: Boolean(latestUnverified),
    requiresMfaSetup: false,
    requiresMfaVerify: aal?.currentLevel !== 'aal2',
    factorId: verified[0].id,
    unverifiedFactorId: latestUnverified?.id,
  };
}

export async function getCurrentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) return null;
  const bundle = await fetchUserBundle(authUser.id);
  if (!bundle || bundle.status !== 'ACTIVE') {
    await supabase.auth.signOut();
    return null;
  }
  return bundle.user;
}

export async function loginCustomer(email: string, password: string): Promise<User> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.user) {
    throw new Error('Invalid email or password.');
  }
  const bundle = await fetchUserBundle(data.user.id);
  if (!bundle) {
    await sb.auth.signOut();
    throw new Error('Profile record could not be loaded. Please try again.');
  }
  if (bundle.status !== 'ACTIVE') {
    await sb.auth.signOut();
    throw new Error(
      bundle.status === 'BLOCKED'
        ? 'This account has been blocked by an administrator. Contact support.'
        : 'This account has been deleted.'
    );
  }
  emitTopic('auth');
  emitTopic('cart');
  emitTopic('wishlist');
  return bundle.user;
}

export async function signupCustomer(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
  adultConfirmed?: boolean;
  accountNoticeAccepted?: boolean;
  marketingConsent?: boolean;
}): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: `${window.location.origin}/verify-email`,
      data: {
        name: input.name.trim(),
        phone: input.phone.trim(),
        adultConfirmed: Boolean(input.adultConfirmed ?? true),
        accountNoticeAccepted: Boolean(input.accountNoticeAccepted ?? true),
        marketingConsent: Boolean(input.marketingConsent ?? false),
      },
    },
  });
  if (error) throw new Error(error.message);
  if (!data.session || !data.user) {
    return { user: null, needsEmailConfirmation: true };
  }
  const bundle = await fetchUserBundle(data.user.id);
  emitTopic('auth');
  return { user: bundle?.user ?? null, needsEmailConfirmation: false };
}

export async function logoutCustomer(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
  }
  emitTopic('auth');
  emitTopic('cart');
  emitTopic('wishlist');
}

export async function updateProfile(
  userId: string,
  patch: Pick<User, 'name' | 'phone'>
): Promise<User> {
  const sb = requireSupabaseClient();
  const { error } = await sb
    .from('profiles')
    .update({
      name: patch.name.trim(),
      phone: patch.phone.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);
  if (error) throw new Error(error.message);
  const bundle = await fetchUserBundle(userId);
  if (!bundle) throw new Error('Unable to reload updated profile.');
  emitTopic('auth');
  return bundle.user;
}

export async function saveAddress(
  userId: string,
  address: Omit<Address, 'id'> & { id?: string }
): Promise<User> {
  const sb = requireSupabaseClient();
  if (address.isDefault) {
    await sb.from('addresses').update({ is_default: false }).eq('user_id', userId);
  }

  const rowPayload = {
    user_id: userId,
    label: address.label.trim() || 'Home',
    recipient_name: address.recipientName.trim(),
    phone: address.phone.trim(),
    line1: address.line1.trim(),
    line2: address.line2?.trim() || null,
    city: address.city.trim(),
    state: address.state.trim(),
    pin_code: address.pinCode.trim(),
    is_default: Boolean(address.isDefault),
  };

  if (address.id && !address.id.startsWith('addr_')) {
    const { error } = await sb.from('addresses').update(rowPayload).eq('id', address.id).eq('user_id', userId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await sb.from('addresses').insert(rowPayload);
    if (error) throw new Error(error.message);
  }

  const bundle = await fetchUserBundle(userId);
  if (!bundle) throw new Error('Unable to reload addresses.');
  emitTopic('auth');
  return bundle.user;
}

export async function deleteAddress(userId: string, addressId: string): Promise<User> {
  const sb = requireSupabaseClient();
  const { error } = await sb.from('addresses').delete().eq('id', addressId).eq('user_id', userId);
  if (error) throw new Error(error.message);
  const bundle = await fetchUserBundle(userId);
  if (!bundle) throw new Error('Unable to reload addresses.');
  emitTopic('auth');
  return bundle.user;
}

export async function loginAdmin(email: string, password: string): Promise<User> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.user) {
    throw new Error('Invalid email or password.');
  }
  const bundle = await fetchUserBundle(data.user.id);
  if (!bundle || bundle.status !== 'ACTIVE' || (bundle.dbRole !== 'ADMIN' && bundle.dbRole !== 'STAFF')) {
    await sb.auth.signOut();
    throw new Error('This account does not have admin or staff access.');
  }
  emitTopic('admin-auth');
  emitTopic('auth');
  return bundle.user;
}

export async function getCurrentAdmin(): Promise<User | null> {
  if (!supabase) return null;
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) return null;
  const bundle = await fetchUserBundle(authUser.id);
  if (!bundle || bundle.status !== 'ACTIVE' || (bundle.dbRole !== 'ADMIN' && bundle.dbRole !== 'STAFF')) {
    return null;
  }
  return bundle.user;
}

export async function logoutAdmin(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
  }
  emitTopic('admin-auth');
  emitTopic('auth');
}
