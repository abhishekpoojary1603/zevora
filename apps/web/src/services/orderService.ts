import { BRAND_INFO } from '../data/catalog';
import { SEED_ORDERS } from '../data/seed';
import type {
  CartItem,
  DeliveryDetails,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  User,
} from '../types';
import { createId, createOrderId } from '../utils/ids';
import { CAN_CANCEL_STATUSES, ORDER_STATUS_META } from '../utils/pricing';
import { emitTopic, mockDelay, readStorage, writeStorage } from './storage';

const KEY = 'orders';

function ensureOrdersSeeded(): Order[] {
  const existing = readStorage<Order[] | null>(KEY, null);
  if (existing && existing.length > 0) return existing;
  writeStorage(KEY, SEED_ORDERS);
  return SEED_ORDERS;
}

export function calculateDeliveryFee(subtotal: number): number {
  return subtotal >= BRAND_INFO.freeDeliveryThreshold ? 0 : BRAND_INFO.standardDeliveryFee;
}

export async function getAllOrders(): Promise<Order[]> {
  const list = ensureOrdersSeeded();
  return mockDelay(
    [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    90
  );
}

export async function getOrdersByUser(userId: string): Promise<Order[]> {
  const all = await getAllOrders();
  return all.filter((o) => o.userId === userId);
}

export async function getOrderById(orderId: string): Promise<Order | undefined> {
  const all = await getAllOrders();
  return all.find((o) => o.id === orderId);
}

export async function createOrderWithPayment(input: {
  user: User;
  items: CartItem[];
  delivery: DeliveryDetails;
  utr: string;
  screenshotMediaId?: string;
  screenshotFileName?: string;
}): Promise<Order> {
  const existing = ensureOrdersSeeded();
  const now = new Date().toISOString();
  const orderId = createOrderId();

  // Snapshot prices & customisations so future catalog edits never alter past orders.
  const snapshots: OrderItemSnapshot[] = input.items.map((item) => ({
    id: createId('oi'),
    collectionId: item.collectionId,
    collectionName: item.collectionName,
    tier: item.tier,
    hamperName: item.hamperName,
    hamperImage: item.hamperImage,
    quantity: item.quantity,
    unitBasePrice: item.basePrice,
    unitAddOnsPrice: item.addOnsTotal,
    unitTotalPrice: item.unitPrice,
    lineTotal: item.unitPrice * item.quantity,
    customisation: structuredClone(item.customisation),
    addOnSnapshots: item.addOnSnapshots.map((s) => ({ ...s })),
  }));

  const subtotal = snapshots.reduce((sum, s) => sum + s.lineTotal, 0);
  const deliveryFee = calculateDeliveryFee(subtotal);
  const totalAmount = subtotal + deliveryFee;

  const order: Order = {
    id: orderId,
    userId: input.user.id,
    customerName: input.user.name,
    customerEmail: input.user.email,
    items: snapshots,
    delivery: { ...input.delivery },
    subtotal,
    deliveryFee,
    totalAmount,
    status: 'payment_pending', // NEVER mark paid automatically
    payment: {
      id: createId('pay'),
      orderId,
      amount: totalAmount,
      method: 'upi_qr',
      utr: input.utr.trim().toUpperCase(),
      screenshotMediaId: input.screenshotMediaId,
      screenshotFileName: input.screenshotFileName,
      status: 'pending',
      submittedAt: now,
    },
    statusHistory: [
      { status: 'placed', label: 'Placed', timestamp: now },
      {
        status: 'payment_pending',
        label: ORDER_STATUS_META.payment_pending.label,
        note: `UTR submitted: ${input.utr.trim().toUpperCase()}`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  writeStorage(KEY, [order, ...existing]);
  emitTopic('orders');
  return mockDelay(order, 240);
}

export async function resubmitPaymentProof(input: {
  orderId: string;
  utr: string;
  screenshotMediaId?: string;
  screenshotFileName?: string;
}): Promise<Order> {
  const all = ensureOrdersSeeded();
  const idx = all.findIndex((o) => o.id === input.orderId);
  if (idx === -1) throw new Error('Order not found.');
  const now = new Date().toISOString();
  const current = all[idx];

  all[idx] = {
    ...current,
    status: 'payment_pending',
    payment: {
      ...current.payment,
      utr: input.utr.trim().toUpperCase(),
      screenshotMediaId: input.screenshotMediaId ?? current.payment.screenshotMediaId,
      screenshotFileName: input.screenshotFileName ?? current.payment.screenshotFileName,
      status: 'pending',
      rejectionReason: undefined,
      submittedAt: now,
    },
    statusHistory: [
      ...current.statusHistory,
      {
        status: 'payment_pending',
        label: ORDER_STATUS_META.payment_pending.label,
        note: `Resubmitted UTR: ${input.utr.trim().toUpperCase()}`,
        timestamp: now,
      },
    ],
    updatedAt: now,
  };

  writeStorage(KEY, all);
  emitTopic('orders');
  return mockDelay(all[idx], 180);
}

export async function cancelOrder(orderId: string, reason = 'Cancelled by customer'): Promise<Order> {
  const all = ensureOrdersSeeded();
  const idx = all.findIndex((o) => o.id === orderId);
  if (idx === -1) throw new Error('Order not found.');
  const current = all[idx];
  if (!CAN_CANCEL_STATUSES.includes(current.status)) {
    throw new Error('Orders cannot be cancelled once crafting has begun.');
  }
  const now = new Date().toISOString();
  all[idx] = {
    ...current,
    status: 'cancelled',
    statusHistory: [
      ...current.statusHistory,
      {
        status: 'cancelled',
        label: ORDER_STATUS_META.cancelled.label,
        note: reason,
        timestamp: now,
      },
    ],
    updatedAt: now,
  };
  writeStorage(KEY, all);
  emitTopic('orders');
  return mockDelay(all[idx], 160);
}

export async function approvePayment(orderId: string): Promise<Order> {
  const all = ensureOrdersSeeded();
  const idx = all.findIndex((o) => o.id === orderId);
  if (idx === -1) throw new Error('Order not found.');
  const current = all[idx];
  const now = new Date().toISOString();

  all[idx] = {
    ...current,
    status: 'payment_verified',
    payment: {
      ...current.payment,
      status: 'verified',
      rejectionReason: undefined,
      verifiedAt: now,
    },
    statusHistory: [
      ...current.statusHistory,
      {
        status: 'payment_verified',
        label: ORDER_STATUS_META.payment_verified.label,
        note: 'Verified by Zevora admin.',
        timestamp: now,
      },
    ],
    updatedAt: now,
  };
  writeStorage(KEY, all);
  emitTopic('orders');
  return mockDelay(all[idx], 140);
}

export async function rejectPayment(orderId: string, reason: string): Promise<Order> {
  const all = ensureOrdersSeeded();
  const idx = all.findIndex((o) => o.id === orderId);
  if (idx === -1) throw new Error('Order not found.');
  const current = all[idx];
  const now = new Date().toISOString();

  all[idx] = {
    ...current,
    status: 'payment_rejected',
    payment: {
      ...current.payment,
      status: 'rejected',
      rejectionReason: reason.trim() || 'Transaction ID could not be verified.',
    },
    statusHistory: [
      ...current.statusHistory,
      {
        status: 'payment_rejected',
        label: ORDER_STATUS_META.payment_rejected.label,
        note: reason.trim() || 'Transaction ID could not be verified.',
        timestamp: now,
      },
    ],
    updatedAt: now,
  };
  writeStorage(KEY, all);
  emitTopic('orders');
  return mockDelay(all[idx], 140);
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  note?: string
): Promise<Order> {
  const all = ensureOrdersSeeded();
  const idx = all.findIndex((o) => o.id === orderId);
  if (idx === -1) throw new Error('Order not found.');
  const current = all[idx];
  const now = new Date().toISOString();

  all[idx] = {
    ...current,
    status,
    statusHistory: [
      ...current.statusHistory,
      {
        status,
        label: ORDER_STATUS_META[status].label,
        note: note?.trim() || undefined,
        timestamp: now,
      },
    ],
    updatedAt: now,
  };
  writeStorage(KEY, all);
  emitTopic('orders');
  return mockDelay(all[idx], 120);
}
