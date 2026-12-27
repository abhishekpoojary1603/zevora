/**
 * Typed HTTP API client for Zevora Backend (/api/v1).
 * - Uses HttpOnly cookie sessions (`credentials: 'include'`). NEVER stores tokens in localStorage.
 * - Attaches per-session X-CSRF-Token on all state-changing requests.
 * - Supports Idempotency-Key header for orders and payments.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let memoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  memoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return memoryCsrfToken;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly requestId?: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    rawBody?: BodyInit;
    contentType?: string;
    idempotencyKey?: string;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.rawBody) {
    headers['Content-Type'] = options.contentType || 'application/octet-stream';
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET' && memoryCsrfToken) {
    headers['X-CSRF-Token'] = memoryCsrfToken;
  }

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include', // Sends HttpOnly session cookie securely
    headers,
    body: options.rawBody ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; requestId?: string; details?: unknown } }
    | T
    | null;

  if (!res.ok) {
    const errObj = (data as { error?: { code?: string; message?: string; requestId?: string; details?: unknown } })?.error;
    throw new ApiClientError(
      errObj?.message || 'Request failed. Please try again.',
      res.status,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.requestId,
      errObj?.details
    );
  }

  return data as T;
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
