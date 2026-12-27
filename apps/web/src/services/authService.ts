import { SEED_USERS } from '../data/seed';
import type { Address, User } from '../types';
import { createId } from '../utils/ids';
import { emitTopic, mockDelay, readStorage, removeStorage, writeStorage } from './storage';

const KEYS = {
  users: 'users',
  sessionUserId: 'session_user_id',
  adminSession: 'admin_session_id',
};

function ensureUsersSeeded(): User[] {
  const existing = readStorage<User[] | null>(KEYS.users, null);
  if (existing && existing.length > 0) return existing;
  writeStorage(KEYS.users, SEED_USERS);
  return SEED_USERS;
}

export function getPublicUser(user: User): User {
  return { ...user };
}

export async function getCurrentUser(): Promise<User | null> {
  const users = ensureUsersSeeded();
  const id = readStorage<string | null>(KEYS.sessionUserId, null);
  if (!id) return mockDelay(null, 20);
  const found = users.find((u) => u.id === id) ?? null;
  if (found?.isBlocked) {
    removeStorage(KEYS.sessionUserId);
    return mockDelay(null, 20);
  }
  return mockDelay(found, 20);
}

export async function loginCustomer(email: string, password: string): Promise<User> {
  const users = ensureUsersSeeded();
  const cleanEmail = email.trim().toLowerCase();
  const user = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user) throw new Error('No account found with this email.');
  if (user.passwordHash !== password) throw new Error('Incorrect password. Please try again.');
  if (user.isBlocked) {
    throw new Error('This account has been blocked by an administrator. Contact support.');
  }
  writeStorage(KEYS.sessionUserId, user.id);
  emitTopic('auth');
  return mockDelay(user, 180);
}

export async function signupCustomer(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<User> {
  const users = ensureUsersSeeded();
  const cleanEmail = input.email.trim().toLowerCase();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }
  const newUser: User = {
    id: createId('usr'),
    name: input.name.trim(),
    email: cleanEmail,
    phone: input.phone.trim(),
    role: 'customer',
    passwordHash: input.password,
    addresses: [],
    isBlocked: false,
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.users, [...users, newUser]);
  writeStorage(KEYS.sessionUserId, newUser.id);
  emitTopic('auth');
  emitTopic('users');
  return mockDelay(newUser, 200);
}

export async function logoutCustomer(): Promise<void> {
  removeStorage(KEYS.sessionUserId);
  emitTopic('auth');
  await mockDelay(null, 50);
}

export async function updateProfile(
  userId: string,
  patch: Pick<User, 'name' | 'phone'>
): Promise<User> {
  const users = ensureUsersSeeded();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found.');
  users[idx] = { ...users[idx], name: patch.name.trim(), phone: patch.phone.trim() };
  writeStorage(KEYS.users, users);
  emitTopic('auth');
  emitTopic('users');
  return mockDelay(users[idx], 100);
}

export async function saveAddress(
  userId: string,
  address: Omit<Address, 'id'> & { id?: string }
): Promise<User> {
  const users = ensureUsersSeeded();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found.');
  const user = users[idx];
  const addrId = address.id ?? createId('addr');
  const nextAddress: Address = { ...address, id: addrId };

  let nextAddresses = user.addresses.some((a) => a.id === addrId)
    ? user.addresses.map((a) => (a.id === addrId ? nextAddress : a))
    : [...user.addresses, nextAddress];

  if (nextAddress.isDefault || nextAddresses.length === 1) {
    nextAddresses = nextAddresses.map((a) => ({ ...a, isDefault: a.id === addrId }));
  }

  users[idx] = { ...user, addresses: nextAddresses };
  writeStorage(KEYS.users, users);
  emitTopic('auth');
  emitTopic('users');
  return mockDelay(users[idx], 100);
}

export async function deleteAddress(userId: string, addressId: string): Promise<User> {
  const users = ensureUsersSeeded();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found.');
  const nextAddresses = users[idx].addresses.filter((a) => a.id !== addressId);
  users[idx] = { ...users[idx], addresses: nextAddresses };
  writeStorage(KEYS.users, users);
  emitTopic('auth');
  return mockDelay(users[idx], 80);
}

export async function loginAdmin(email: string, password: string): Promise<User> {
  const users = ensureUsersSeeded();
  const admin = users.find(
    (u) => u.role === 'admin' && u.email.toLowerCase() === email.trim().toLowerCase()
  );
  if (!admin || admin.passwordHash !== password) {
    throw new Error('Invalid admin credentials. (Demo: admin@zevora.example / admin123)');
  }
  writeStorage(KEYS.adminSession, admin.id);
  emitTopic('admin-auth');
  return mockDelay(admin, 150);
}

export async function getCurrentAdmin(): Promise<User | null> {
  const users = ensureUsersSeeded();
  const adminId = readStorage<string | null>(KEYS.adminSession, null);
  if (!adminId) return mockDelay(null, 20);
  return mockDelay(users.find((u) => u.id === adminId && u.role === 'admin') ?? null, 20);
}

export async function logoutAdmin(): Promise<void> {
  removeStorage(KEYS.adminSession);
  emitTopic('admin-auth');
  await mockDelay(null, 40);
}
