import type { CartItem } from '../types';
import { emitTopic, mockDelay, readStorage, writeStorage } from './storage';

const KEY = 'cart_items';
const BUY_NOW_KEY = 'buy_now_item';

export async function getCartItems(): Promise<CartItem[]> {
  return mockDelay(readStorage<CartItem[]>(KEY, []), 30);
}

export async function saveCartItems(items: CartItem[]): Promise<CartItem[]> {
  writeStorage(KEY, items);
  emitTopic('cart');
  return mockDelay(items, 20);
}

export async function setBuyNowItem(item: CartItem | null): Promise<void> {
  writeStorage(BUY_NOW_KEY, item);
  await mockDelay(null, 10);
}

export async function getBuyNowItem(): Promise<CartItem | null> {
  return mockDelay(readStorage<CartItem | null>(BUY_NOW_KEY, null), 10);
}
