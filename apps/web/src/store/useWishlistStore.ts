import { create } from 'zustand';
import { getWishlist, toggleWishlistItemInDb } from '../services/userService';
import { subscribeTopic } from '../services/storage';
import type { WishlistItem } from '../types';

interface WishlistState {
  items: WishlistItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggle: (item: WishlistItem) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  has: (id: string) => boolean;
}

export const useWishlistStore = create<WishlistState>((set, get) => ({
  items: [],
  hydrated: false,

  hydrate: async () => {
    const items = await getWishlist();
    set({ items, hydrated: true });
  },

  toggle: async (item) => {
    const exists = get().items.some((i) => i.id === item.id);
    const next = exists
      ? get().items.filter((i) => i.id !== item.id)
      : [item, ...get().items];
    set({ items: next });
    await toggleWishlistItemInDb(item, !exists);
    return !exists;
  },

  remove: async (id) => {
    const existing = get().items.find((i) => i.id === id);
    const next = get().items.filter((i) => i.id !== id);
    set({ items: next });
    if (existing) {
      await toggleWishlistItemInDb(existing, false);
    }
  },

  has: (id) => get().items.some((i) => i.id === id),
}));

subscribeTopic('auth', () => {
  void useWishlistStore.getState().hydrate();
});
