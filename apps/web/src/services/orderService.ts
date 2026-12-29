import { BRAND_INFO } from '../data/catalog';
import { requireSupabaseClient } from '../lib/supabase';
import type {
  AddOnSnapshot,
  AddOnType,
  CartItem,
  CollectionId,
  Customisation,
  DeliveryDetails,
  HamperTier,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  OrderStatusEvent,
  User,
} from '../types';
import { ORDER_STATUS_META } from '../utils/pricing';
import { createIdempotencyKey } from './apiClient';
import { getMediaRecord, uploadValidatedImage } from './mediaStore';
import { emitTopic } from './storage';

const DB_STATUS_TO_UI: Record<string, OrderStatus> = {
  PENDING_PAYMENT: 'placed',
  VERIFICATION_PENDING: 'payment_pending',
  PAYMENT_VERIFIED: 'payment_verified',
  PAYMENT_REJECTED: 'payment_rejected',
  BEING_CRAFTED: 'being_crafted',
  PACKED: 'packed',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

const UI_STATUS_TO_DB: Record<OrderStatus, string> = {
  placed: 'PENDING_PAYMENT',
  payment_pending: 'VERIFICATION_PENDING',
  payment_verified: 'PAYMENT_VERIFIED',
  payment_rejected: 'PAYMENT_REJECTED',
  being_crafted: 'BEING_CRAFTED',
  packed: 'PACKED',
  shipped: 'SHIPPED',
  delivered: 'DELIVERED',
  cancelled: 'CANCELLED',
};

const ADDON_TYPE_TO_DB: Record<AddOnType, string> = {
  'resin-art': 'RESIN_ART',
  'mystery-box': 'MYSTERY_BOX',
  doll: 'DOLL',
};

const DB_CODE_TO_ADDON_TYPE: Record<string, AddOnType> = {
  RESIN_ART: 'resin-art',
  MYSTERY_BOX: 'mystery-box',
  DOLL: 'doll',
};

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function calculateDeliveryFee(subtotal: number): number {
  return subtotal >= BRAND_INFO.freeDeliveryThreshold ? 0 : BRAND_INFO.standardDeliveryFee;
}

function mapOrderRow(row: Record<string, unknown>, profileFallback?: { name: string; email: string }): Order {
  const status = DB_STATUS_TO_UI[String(row.status)] ?? 'placed';
  const profRaw = row.profiles as { name?: string; email?: string } | { name?: string; email?: string }[] | null | undefined;
  const prof = Array.isArray(profRaw) ? profRaw[0] : profRaw;

  const rawItems = (Array.isArray(row.order_items) ? row.order_items : []) as Record<string, unknown>[];
  const items: OrderItemSnapshot[] = rawItems.map((it) => {
    const hRaw = it.hampers as { collections?: { slug?: string; image_path?: string } | { slug?: string; image_path?: string }[] } | undefined;
    const h = Array.isArray(hRaw) ? hRaw[0] : hRaw;
    const colRaw = h?.collections;
    const col = Array.isArray(colRaw) ? colRaw[0] : colRaw;

    const addOnRaw = (Array.isArray(it.addons_snapshot) ? it.addons_snapshot : []) as Record<string, unknown>[];
    const addOnSnapshots: AddOnSnapshot[] = addOnRaw.map((a, idx) => ({
      id: `${String(it.id)}-ao-${idx}`,
      type: DB_CODE_TO_ADDON_TYPE[String(a.code)] ?? 'resin-art',
      name: String(a.name ?? ''),
      price: Math.round(Number(a.pricePaise ?? 0) / 100),
      summary: String(a.summary ?? ''),
    }));

    const unitBase = Math.round(Number(it.unit_base_paise ?? 0) / 100);
    const unitAddons = Math.round(Number(it.unit_addons_paise ?? 0) / 100);

    return {
      id: String(it.id),
      collectionId: (col?.slug ?? 'gentlemans-affair') as CollectionId,
      collectionName: String(it.collection_name ?? ''),
      tier: String(it.tier ?? 'MIN').toLowerCase() as HamperTier,
      hamperName: String(it.hamper_name ?? ''),
      hamperImage: col?.image_path ?? '/assets/logo.jpeg',
      quantity: Number(it.quantity ?? 1),
      unitBasePrice: unitBase,
      unitAddOnsPrice: unitAddons,
      unitTotalPrice: unitBase + unitAddons,
      lineTotal: Math.round(Number(it.line_total_paise ?? 0) / 100),
      customisation: (it.customisation_snapshot ?? { id: String(it.id), products: [] }) as Customisation,
      addOnSnapshots,
    };
  });

  const rawPayments = (Array.isArray(row.payments) ? row.payments : []) as Record<string, unknown>[];
  const latestPayment = [...rawPayments].sort(
    (a, b) => new Date(String(b.created_at ?? 0)).getTime() - new Date(String(a.created_at ?? 0)).getTime()
  )[0];

  const rawHistory = (Array.isArray(row.order_status_history) ? row.order_status_history : []) as Record<string, unknown>[];
  const statusHistory: OrderStatusEvent[] = [...rawHistory]
    .sort((a, b) => new Date(String(a.created_at ?? 0)).getTime() - new Date(String(b.created_at ?? 0)).getTime())
    .map((h) => {
      const uiSt = DB_STATUS_TO_UI[String(h.to_status)] ?? 'placed';
      return {
        status: uiSt,
        label: ORDER_STATUS_META[uiSt].label,
        note: h.note ? String(h.note) : undefined,
        timestamp: String(h.created_at),
      };
    });

  const deliveryRaw = (row.delivery_snapshot ?? {}) as Partial<DeliveryDetails>;
  const delivery: DeliveryDetails = {
    recipientName: deliveryRaw.recipientName ?? 'Recipient',
    phone: deliveryRaw.phone ?? '',
    line1: deliveryRaw.line1 ?? '',
    line2: deliveryRaw.line2,
    city: deliveryRaw.city ?? String(row.delivery_city ?? ''),
    state: deliveryRaw.state ?? String(row.delivery_state ?? ''),
    pinCode: deliveryRaw.pinCode ?? String(row.delivery_pin_code ?? ''),
    deliveryDate: deliveryRaw.deliveryDate ?? String(row.delivery_date ?? ''),
    giftMessage: deliveryRaw.giftMessage,
    hidePrice: Boolean(deliveryRaw.hidePrice ?? row.hide_price_from_recipient ?? true),
  };

  return {
    id: String(row.id),
    userId: String(row.user_id),
    customerName: prof?.name ?? profileFallback?.name ?? 'Customer',
    customerEmail: prof?.email ?? profileFallback?.email ?? '',
    items,
    delivery,
    subtotal: Math.round(Number(row.subtotal_paise ?? 0) / 100),
    deliveryFee: Math.round(Number(row.delivery_fee_paise ?? 0) / 100),
    totalAmount: Math.round(Number(row.total_paise ?? 0) / 100),
    status,
    payment: {
      id: String(latestPayment?.id ?? ''),
      orderId: String(row.id),
      amount: Math.round(Number(latestPayment?.amount_paise ?? row.total_paise ?? 0) / 100),
      method: 'upi_qr',
      utr: latestPayment?.utr_last4 ? `••••${String(latestPayment.utr_last4)}` : 'Pending',
      screenshotMediaId: latestPayment?.screenshot_upload_id ? String(latestPayment.screenshot_upload_id) : undefined,
      status:
        latestPayment?.status === 'VERIFIED'
          ? 'verified'
          : latestPayment?.status === 'REJECTED'
          ? 'rejected'
          : 'pending',
      rejectionReason: latestPayment?.review_reason ? String(latestPayment.review_reason) : undefined,
      submittedAt: String(latestPayment?.created_at ?? row.created_at),
      verifiedAt: latestPayment?.reviewed_at ? String(latestPayment.reviewed_at) : undefined,
    },
    statusHistory,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const ORDER_SELECT = `
  id,
  order_number,
  user_id,
  status,
  subtotal_paise,
  delivery_fee_paise,
  total_paise,
  delivery_snapshot,
  delivery_city,
  delivery_state,
  delivery_pin_code,
  delivery_date,
  hide_price_from_recipient,
  created_at,
  updated_at,
  profiles ( name, email ),
  order_items (
    id,
    hamper_id,
    collection_name,
    hamper_name,
    tier,
    quantity,
    unit_base_paise,
    unit_addons_paise,
    line_total_paise,
    customisation_snapshot,
    addons_snapshot,
    hampers ( collections ( slug, image_path ) )
  ),
  order_status_history (
    id,
    to_status,
    note,
    created_at
  ),
  payments (
    id,
    amount_paise,
    utr_last4,
    screenshot_upload_id,
    status,
    review_reason,
    created_at,
    reviewed_at
  )
`;

export async function getAllOrders(): Promise<Order[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('orders')
    .select(ORDER_SELECT)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapOrderRow(row as unknown as Record<string, unknown>));
}

export async function getOrdersByUser(userId: string): Promise<Order[]> {
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('orders')
    .select(ORDER_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapOrderRow(row as unknown as Record<string, unknown>));
}

export async function getOrderById(orderId: string): Promise<Order | undefined> {
  if (!isUuid(orderId)) return undefined;
  const sb = requireSupabaseClient();
  const { data, error } = await sb
    .from('orders')
    .select(ORDER_SELECT)
    .eq('id', orderId)
    .maybeSingle();
  if (error || !data) return undefined;
  return mapOrderRow(data as unknown as Record<string, unknown>);
}

async function resolveUploadId(mediaId: string | undefined, purpose: 'RESIN_ART' | 'PAYMENT_SCREENSHOT'): Promise<string | null> {
  if (!mediaId) return null;
  if (isUuid(mediaId)) return mediaId;
  const record = await getMediaRecord(mediaId);
  if (!record?.blob) return null;
  const uploaded = await uploadValidatedImage(record.blob, purpose);
  return uploaded.id;
}

export async function createOrderWithPayment(input: {
  user: User;
  items: CartItem[];
  delivery: DeliveryDetails;
  utr: string;
  screenshotMediaId?: string;
  screenshotFileName?: string;
}): Promise<Order> {
  const sb = requireSupabaseClient();

  // Resolve real UUID hamper IDs & upload any local draft photos through validate-upload Edge Function
  const rpcItems = [];
  for (const item of input.items) {
    let hamperUuid = item.hamperId;
    if (!isUuid(hamperUuid)) {
      const { data: col } = await sb.from('collections').select('id').eq('slug', item.collectionId).single();
      const { data: h } = await sb.from('hampers').select('id').eq('collection_id', col!.id).eq('tier', item.tier.toUpperCase()).single();
      if (!h?.id) throw new Error(`Hamper not found for ${item.hamperName}`);
      hamperUuid = h.id;
    }

    let customisation = structuredClone(item.customisation);
    if (customisation.resinArt?.photoMediaId) {
      const uploadedResinId = await resolveUploadId(customisation.resinArt.photoMediaId, 'RESIN_ART');
      if (uploadedResinId) {
        customisation = {
          ...customisation,
          resinArt: { ...customisation.resinArt, photoMediaId: uploadedResinId },
        };
      }
    }

    const addonCodes = item.addOnSnapshots.map((a) => ADDON_TYPE_TO_DB[a.type]);
    const addonSummaries: Record<string, string> = {};
    for (const a of item.addOnSnapshots) {
      addonSummaries[ADDON_TYPE_TO_DB[a.type]] = a.summary;
    }

    rpcItems.push({
      hamperId: hamperUuid,
      quantity: item.quantity,
      addonCodes,
      addonSummaries,
      customisation,
    });
  }

  // 1. Create order atomically (server computes authoritative prices & reserves stock!)
  const { data: orderId, error: orderErr } = await sb.rpc('create_order_multi_atomic', {
    p_idempotency_key: createIdempotencyKey(),
    p_items: rpcItems,
    p_delivery: input.delivery,
    p_delivery_date: input.delivery.deliveryDate,
    p_hide_price: input.delivery.hidePrice,
  });
  if (orderErr || !orderId) {
    throw new Error(orderErr?.message || 'Could not create order.');
  }

  // 2. Upload optional payment screenshot through validate-upload Edge Function
  const screenshotUploadId = await resolveUploadId(input.screenshotMediaId, 'PAYMENT_SCREENSHOT');

  // 3. Submit payment proof (sets status to VERIFICATION_PENDING; NEVER auto-marks paid!)
  const { error: payErr } = await sb.rpc('submit_payment_proof', {
    p_order_id: orderId,
    p_idempotency_key: createIdempotencyKey(),
    p_utr: input.utr.trim().toUpperCase(),
    p_screenshot_upload_id: screenshotUploadId,
  });
  if (payErr) {
    throw new Error(payErr.message);
  }

  emitTopic('orders');
  emitTopic('catalog');
  const created = await getOrderById(String(orderId));
  if (!created) throw new Error('Order created but could not be reloaded.');
  return created;
}

export async function resubmitPaymentProof(input: {
  orderId: string;
  utr: string;
  screenshotMediaId?: string;
  screenshotFileName?: string;
}): Promise<Order> {
  const sb = requireSupabaseClient();
  const screenshotUploadId = await resolveUploadId(input.screenshotMediaId, 'PAYMENT_SCREENSHOT');

  const { error } = await sb.rpc('submit_payment_proof', {
    p_order_id: input.orderId,
    p_idempotency_key: createIdempotencyKey(),
    p_utr: input.utr.trim().toUpperCase(),
    p_screenshot_upload_id: screenshotUploadId,
  });
  if (error) throw new Error(error.message);

  emitTopic('orders');
  const updated = await getOrderById(input.orderId);
  if (!updated) throw new Error('Order could not be reloaded.');
  return updated;
}

export async function cancelOrder(orderId: string, reason = 'Cancelled by customer'): Promise<Order> {
  const sb = requireSupabaseClient();
  const { error } = await sb.rpc('cancel_order_atomic', {
    p_order_id: orderId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);

  emitTopic('orders');
  emitTopic('catalog');
  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('Order could not be reloaded.');
  return updated;
}

export async function approvePayment(orderId: string, bankChecked = false): Promise<Order> {
  const sb = requireSupabaseClient();
  const { error } = await sb.rpc('admin_review_payment', {
    p_order_id: orderId,
    p_approve: true,
    p_bank_checked: bankChecked,
    p_reason: '',
  });
  if (error) throw new Error(error.message);

  emitTopic('orders');
  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('Order could not be reloaded.');
  return updated;
}

export async function rejectPayment(orderId: string, reason: string): Promise<Order> {
  const sb = requireSupabaseClient();
  const { error } = await sb.rpc('admin_review_payment', {
    p_order_id: orderId,
    p_approve: false,
    p_bank_checked: false,
    p_reason: reason.trim() || 'Transaction ID could not be matched in bank statement.',
  });
  if (error) throw new Error(error.message);

  emitTopic('orders');
  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('Order could not be reloaded.');
  return updated;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  note?: string
): Promise<Order> {
  const sb = requireSupabaseClient();
  if (status === 'cancelled') {
    return cancelOrder(orderId, note || 'Cancelled by admin');
  }
  const dbStatus = UI_STATUS_TO_DB[status];
  const { error } = await sb.rpc('admin_update_order_status', {
    p_order_id: orderId,
    p_next_status: dbStatus,
    p_note: note?.trim() || '',
  });
  if (error) throw new Error(error.message);

  emitTopic('orders');
  emitTopic('catalog');
  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('Order could not be reloaded.');
  return updated;
}
