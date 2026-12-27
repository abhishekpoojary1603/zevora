/**
 * Shared types, enums, money/time helpers, order state machine, and canonical
 * catalog seed used by both apps/api and apps/web so contracts never drift.
 */

export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  STAFF = 'STAFF',
  ADMIN = 'ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  BLOCKED = 'BLOCKED',
  DELETED = 'DELETED',
}

export enum CollectionSlug {
  GENTLEMANS_AFFAIR = 'gentlemans-affair',
  GIRLS_SELF_LOVE = 'girls-self-love',
  A_ROSE_AND_PETALS = 'a-rose-and-petals',
  DAISY_TREATMENT = 'daisy-treatment',
}

export enum HamperTier {
  MIN = 'MIN',
  PREMIUM = 'PREMIUM',
  LUXURY = 'LUXURY',
}

export enum AddOnCode {
  RESIN_ART = 'RESIN_ART',
  MYSTERY_BOX = 'MYSTERY_BOX',
  DOLL = 'DOLL',
}

export enum OrderStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  VERIFICATION_PENDING = 'VERIFICATION_PENDING',
  PAYMENT_VERIFIED = 'PAYMENT_VERIFIED',
  PAYMENT_REJECTED = 'PAYMENT_REJECTED',
  BEING_CRAFTED = 'BEING_CRAFTED',
  PACKED = 'PACKED',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum StockMovementType {
  RESERVE = 'RESERVE',
  RELEASE = 'RELEASE',
  FULFIL = 'FULFIL',
  RESTOCK = 'RESTOCK',
  ADJUST = 'ADJUST',
}

export enum UploadPurpose {
  RESIN_ART = 'RESIN_ART',
  PAYMENT_SCREENSHOT = 'PAYMENT_SCREENSHOT',
  FEEDBACK_PHOTO = 'FEEDBACK_PHOTO',
  QR_CONFIG = 'QR_CONFIG',
}

export enum UploadScanStatus {
  PENDING = 'PENDING',
  CLEAN = 'CLEAN',
  INFECTED = 'INFECTED',
  REJECTED = 'REJECTED',
}

export enum TokenPurpose {
  EMAIL_VERIFY = 'EMAIL_VERIFY',
  PASSWORD_RESET = 'PASSWORD_RESET',
}

export enum ConsentPurpose {
  ACCOUNT_DELIVERY = 'ACCOUNT_DELIVERY',
  MARKETING = 'MARKETING',
  AGE_18_CONFIRMATION = 'AGE_18_CONFIRMATION',
}

export enum DataRequestType {
  ACCESS = 'ACCESS',
  EXPORT = 'EXPORT',
  CORRECTION = 'CORRECTION',
  DELETION = 'DELETION',
  COMPLAINT = 'COMPLAINT',
}

export enum DataRequestStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Strict integer paise conversion helpers (never use floating-point math for money). */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error('Amount must be a non-negative finite number');
  }
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatPaiseINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Format a UTC ISO timestamp for display in Indian Standard Time (IST). */
export function formatUTCtoIST(isoUtc: string | Date): string {
  const date = typeof isoUtc === 'string' ? new Date(isoUtc) : isoUtc;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Authoritative order status transitions enforced on the server. */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING_PAYMENT]: [OrderStatus.VERIFICATION_PENDING, OrderStatus.CANCELLED],
  [OrderStatus.VERIFICATION_PENDING]: [
    OrderStatus.PAYMENT_VERIFIED,
    OrderStatus.PAYMENT_REJECTED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PAYMENT_REJECTED]: [OrderStatus.VERIFICATION_PENDING, OrderStatus.CANCELLED],
  [OrderStatus.PAYMENT_VERIFIED]: [OrderStatus.BEING_CRAFTED, OrderStatus.CANCELLED],
  [OrderStatus.BEING_CRAFTED]: [OrderStatus.PACKED],
  [OrderStatus.PACKED]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

export const CANCELLABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING_PAYMENT,
  OrderStatus.VERIFICATION_PENDING,
  OrderStatus.PAYMENT_REJECTED,
  OrderStatus.PAYMENT_VERIFIED,
];

export const ORDER_STATUS_CUSTOMER_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.PENDING_PAYMENT]: 'Awaiting payment',
  [OrderStatus.VERIFICATION_PENDING]: 'Placed, payment verification pending',
  [OrderStatus.PAYMENT_VERIFIED]: 'Payment verified',
  [OrderStatus.PAYMENT_REJECTED]: 'Payment rejected',
  [OrderStatus.BEING_CRAFTED]: 'Being crafted',
  [OrderStatus.PACKED]: 'Packed',
  [OrderStatus.SHIPPED]: 'Shipped',
  [OrderStatus.DELIVERED]: 'Delivered',
  [OrderStatus.CANCELLED]: 'Cancelled',
};

export const DELIVERY_PRICING = {
  freeThresholdPaise: 120000, // ₹1,200
  standardFeePaise: 7900, // ₹79
} as const;

export const UPLOAD_CONSTRAINTS = {
  maxBytes: 5 * 1024 * 1024, // 5 MB strict
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
} as const;

export const PASSWORD_MIN_LENGTH = 10;
export const PRIVACY_NOTICE_VERSION = '2026-12-27-v1';

export { CATALOG_SEED } from './catalog-seed';
