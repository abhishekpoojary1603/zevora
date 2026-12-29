import { create } from 'zustand';
import {
  addCartItemToBackend,
  clearCartInBackend,
  getBuyNowItem,
  getCartItems,
  removeCartItemFromBackend,
  setBuyNowItem,
  updateCartItemInBackend,
} from '../services/cartService';
import { subscribeTopic } from '../services/storage';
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
    const next = await addCartItemToBackend(item);
    set({ items: next });
  },

  updateItemQuantity: async (itemId, quantity) => {
    const q = Math.max(1, Math.min(20, quantity));
    set({
      items: get().items.map((item) => (item.id === itemId ? { ...item, quantity: q } : item)),
    });
    const next = await updateCartItemInBackend(itemId, { quantity: q });
    set({ items: next });
  },

  updateItem: async (itemId, updated) => {
    set({ items: get().items.map((item) => (item.id === itemId ? updated : item)) });
    const next = await updateCartItemInBackend(itemId, {
      quantity: updated.quantity,
      customisation: updated.customisation,
      addOnSnapshots: updated.addOnSnapshots,
    });
    set({ items: next });
  },

  removeItem: async (itemId) => {
    set({ items: get().items.filter((item) => item.id !== itemId) });
    const next = await removeCartItemFromBackend(itemId);
    set({ items: next });
  },

  clearCart: async () => {
    set({ items: [] });
    await clearCartInBackend();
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

// Re-sync cart when user logs in/out so guest items merge automatically
subscribeTopic('auth', () => {
  void useCartStore.getState().hydrate();
});
