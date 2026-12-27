/**
 * SINGLE SOURCE OF TRUTH FOR ALL DATA RETENTION PERIODS
 * India DPDP Act 2023, DPDP Rules 2025, and CERT-In directions.
 * Adjust values via environment variables or here — never scatter TTL magic numbers.
 */

function envInt(name: string, fallback: number, min: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return parsed;
}

export const RETENTION_CONFIG = {
  /** Unused uploads (never linked to an order or feedback) deleted after 24 hours. */
  unusedUploadHours: 24,

  /** Order-linked photos (Resin Art photos, payment screenshots) purged after delivery. */
  orderPhotosAfterDeliveryDays: envInt('ORDER_PHOTOS_RETENTION_DAYS', 45, 7),

  /** Unpaid orders (PENDING_PAYMENT) auto-cancel & release reserved stock after this window. */
  unpaidOrderExpiryMinutes: envInt('UNPAID_ORDER_EXPIRY_MINUTES', 120, 15),

  /** Security, access & audit logs MUST be retained at least 1 year (365 days minimum). */
  securityAndAuditLogsDays: envInt('SECURITY_LOGS_RETENTION_DAYS', 400, 365),

  /** Customer sessions */
  customerSessionIdleHours: 24 * 7, // 7 days idle
  customerSessionAbsoluteDays: 30,

  /** Admin & Staff sessions — strictly shorter windows */
  staffSessionIdleMinutes: 30,
  staffSessionAbsoluteHours: 8,

  /** Single-use verification tokens */
  emailVerifyTokenHours: 24,
  passwordResetTokenMinutes: 30,

  /** Financial/order records kept for statutory accounting even after account deletion. */
  anonymisedOrderRetentionYears: 8,

  /** Daily encrypted off-host database backups */
  dailyBackupRetentionDays: 35,
} as const;
