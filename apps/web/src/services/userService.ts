import { SEED_USERS } from '../data/seed';
import type { User, WishlistItem } from '../types';
import { emitTopic, mockDelay, readStorage, writeStorage } from './storage';

const USERS_KEY = 'users';
const WISHLIST_KEY = 'wishlist';

export async function getAllUsers(): Promise<User[]> {
  const existing = readStorage<User[] | null>(USERS_KEY, null);
  const users = existing && existing.length > 0 ? existing : SEED_USERS;
  if (!existing) writeStorage(USERS_KEY, users);
  return mockDelay(users, 70);
}

export async function toggleUserBlocked(userId: string): Promise<User> {
  const users = await getAllUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found.');
  if (users[idx].role === 'admin') {
    throw new Error('Admin accounts cannot be blocked.');
  }
  users[idx] = { ...users[idx], isBlocked: !users[idx].isBlocked };
  writeStorage(USERS_KEY, users);
  emitTopic('users');
  emitTopic('auth');
  return mockDelay(users[idx], 100);
}

export async function getWishlist(): Promise<WishlistItem[]> {
  return mockDelay(readStorage<WishlistItem[]>(WISHLIST_KEY, []), 30);
}

export async function saveWishlist(items: WishlistItem[]): Promise<WishlistItem[]> {
  writeStorage(WISHLIST_KEY, items);
  emitTopic('wishlist');
  return mockDelay(items, 20);
}
