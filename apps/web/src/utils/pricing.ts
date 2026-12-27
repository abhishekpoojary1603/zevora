import type {
  AddOn,
  AddOnSnapshot,
  Customisation,
  HamperTier,
  OrderStatus,
} from '../types';

export const TIER_ORDER: Record<HamperTier, number> = {
  min: 1,
  premium: 2,
  luxury: 3,
};

export function includesTier(productIntroducedIn: HamperTier, targetTier: HamperTier): boolean {
  return TIER_ORDER[productIntroducedIn] <= TIER_ORDER[targetTier];
}

export function buildAddOnSnapshots(
  customisation: Customisation,
  addOnsCatalog: AddOn[]
): AddOnSnapshot[] {
  const snapshots: AddOnSnapshot[] = [];
  const byType = new Map(addOnsCatalog.map((a) => [a.type, a]));

  if (customisation.resinArt) {
    const resinDef = byType.get('resin-art');
    if (resinDef) {
      const r = customisation.resinArt;
      const summaryParts = [
        r.variant === 'frame' ? 'Frame' : 'Keychain',
        r.nameText ? `"${r.nameText}"` : '',
        r.selectedColor.name,
        r.photoMediaId ? 'Photo attached' : '',
      ].filter(Boolean);
      snapshots.push({
        id: `${resinDef.id}-${customisation.id}`,
        type: 'resin-art',
        name: resinDef.name,
        price: resinDef.price,
        summary: summaryParts.join(' · '),
      });
    }
  }

  if (customisation.mysteryBox?.added) {
    const mysteryDef = byType.get('mystery-box');
    if (mysteryDef) {
      snapshots.push({
        id: `${mysteryDef.id}-${customisation.id}`,
        type: 'mystery-box',
        name: mysteryDef.name,
        price: mysteryDef.price,
        summary: 'Sealed surprise — contents stay secret',
      });
    }
  }

  if (customisation.doll) {
    const dollDef = byType.get('doll');
    if (dollDef) {
      snapshots.push({
        id: `${dollDef.id}-${customisation.id}`,
        type: 'doll',
        name: dollDef.name,
        price: dollDef.price,
        summary: `${customisation.doll.characterName} · ${customisation.doll.selectedColor.name}`,
      });
    }
  }

  return snapshots;
}

export function calculateAddOnsTotal(snapshots: AddOnSnapshot[]): number {
  return snapshots.reduce((sum, item) => sum + item.price, 0);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; description: string }
> = {
  placed: {
    label: 'Placed',
    colorClass: 'bg-blush text-wine border-wine/20',
    description: 'Your hamper order has been received.',
  },
  payment_pending: {
    label: 'Payment verification pending',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Our team is checking your UPI transaction ID against our bank statement.',
  },
  payment_verified: {
    label: 'Payment Verified',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Payment confirmed! Your hamper is queued for crafting.',
  },
  payment_rejected: {
    label: 'Payment Rejected',
    colorClass: 'bg-rose-50 text-rose-800 border-rose-200',
    description: 'We could not match that UTR. Please resubmit a valid payment proof.',
  },
  being_crafted: {
    label: 'Being Crafted',
    colorClass: 'bg-purple-50 text-purple-800 border-purple-200',
    description: 'Hand-personalising each keepsake and arranging your hamper.',
  },
  packed: {
    label: 'Packed',
    colorClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    description: 'Wrapped in signature ribbons, tissue, and protective cushioning.',
  },
  shipped: {
    label: 'Shipped',
    colorClass: 'bg-sky-50 text-sky-800 border-sky-200',
    description: 'On its way to your loved one.',
  },
  delivered: {
    label: 'Delivered',
    colorClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    description: 'Safely delivered! We hope it made them smile.',
  },
  cancelled: {
    label: 'Cancelled',
    colorClass: 'bg-stone-100 text-stone-700 border-stone-300',
    description: 'This order was cancelled before crafting began.',
  },
};

export const CAN_CANCEL_STATUSES: OrderStatus[] = [
  'placed',
  'payment_pending',
  'payment_verified',
  'payment_rejected',
];

export const ORDER_TIMELINE_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Placed' },
  { status: 'payment_verified', label: 'Payment Verified' },
  { status: 'being_crafted', label: 'Being Crafted' },
  { status: 'packed', label: 'Packed' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' },
];
