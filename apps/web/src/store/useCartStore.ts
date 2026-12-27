import { create } from 'zustand';
import { getBuyNowItem, getCartItems, saveCartItems, setBuyNowItem } from '../services/cartService';
import type { CartItem } from '../types';

interface CartState {
  items: CartItem[];
  buyNowItem: CartItem | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addItem: (item: CartItem) => Promise<void>;
  updateItemQuantity: (itemId: string, quantity: number) => Promise<void>;
  updateItem: (itemId: string, updated: CartItem) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  startBuyNow: (item: CartItem) => Promise<void>;
  clearBuyNow: () => Promise<void>;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  buyNowItem: null,
  hydrated: false,

  hydrate: async () => {
    const [items, buyNowItem] = await Promise.all([getCartItems(), getBuyNowItem()]);
    set({ items, buyNowItem, hydrated: true });
  },

  addItem: async (item) => {
    const next = [item, ...get().items];
    set({ items: next });
    await saveCartItems(next);
  },

  updateItemQuantity: async (itemId, quantity) => {
    const q = Math.max(1, Math.min(20, quantity));
    const next = get().items.map((item) =>
      item.id === itemId ? { ...item, quantity: q } : item
    );
    set({ items: next });
    await saveCartItems(next);
  },

  updateItem: async (itemId, updated) => {
    const next = get().items.map((item) => (item.id === itemId ? updated : item));
    set({ items: next });
    await saveCartItems(next);
  },

  removeItem: async (itemId) => {
    const next = get().items.filter((item) => item.id !== itemId);
    set({ items: next });
    await saveCartItems(next);
  },

  clearCart: async () => {
    set({ items: [] });
    await saveCartItems([]);
  },

  startBuyNow: async (item) => {
    set({ buyNowItem: item });
    await setBuyNowItem(item);
  },

  clearBuyNow: async () => {
    set({ buyNowItem: null });
    await setBuyNowItem(null);
  },
}));
