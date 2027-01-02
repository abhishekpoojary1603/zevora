/**
 * Supabase-backed API adapter preserving the existing page API contract
 * with ZERO changes to UI, styling, layouts, or user flows.
 */
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function setCsrfToken(_token: string | null) {
  // Supabase Auth handles JWT bearer sessions safely without manual CSRF tokens.
}

export function getCsrfToken(): string | null {
  return null;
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

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new ApiClientError(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  return supabase;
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
  const sb = requireSupabase();
  const payload = (options.body ?? {}) as Record<string, unknown>;
  const method = options.method ?? 'GET';

  if (path === '/auth/register' && method === 'POST') {
    const { error } = await sb.auth.signUp({
      email: String(payload.email || '').trim().toLowerCase(),
      password: String(payload.password || ''),
      options: {
        emailRedirectTo: `${window.location.origin}/verify-email`,
        data: {
          name: String(payload.name || '').trim(),
          phone: String(payload.phone || '').trim(),
          adultConfirmed: Boolean(payload.adultConfirmed),
          accountNoticeAccepted: Boolean(payload.accountNoticeAccepted),
          marketingConsent: Boolean(payload.marketingConsent),
        },
      },
    });
    if (error) throw new ApiClientError(error.message, 400, 'SIGNUP_ERROR');
    return { message: 'If this email is eligible, a verification link has been sent.' } as T;
  }

  if (path === '/auth/login' && method === 'POST') {
    const { data, error } = await sb.auth.signInWithPassword({
      email: String(payload.email || '').trim().toLowerCase(),
      password: String(payload.password || ''),
    });
    if (error || !data.user) {
      throw new ApiClientError('Invalid email or password.', 401, 'LOGIN_ERROR');
    }
    const { data: profile, error: profErr } = await sb
      .from('profiles')
      .select('id, name, role, status')
      .eq('id', data.user.id)
      .single();
    if (profErr || !profile || profile.status !== 'ACTIVE') {
      await sb.auth.signOut();
      throw new ApiClientError(
        profile?.status === 'BLOCKED'
          ? 'This account has been blocked by an administrator.'
          : 'Account is unavailable or deleted.',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    let requiresMfaSetup = false;
    let requiresMfaVerify = false;
    if (profile.role === 'ADMIN' || profile.role === 'STAFF') {
      const [{ data: aal }, { data: factors }] = await Promise.all([
        sb.auth.mfa.getAuthenticatorAssuranceLevel(),
        sb.auth.mfa.listFactors(),
      ]);
      const verifiedTotp = (factors?.totp ?? []).filter((f) => f.status === 'verified');
      if (verifiedTotp.length === 0) {
        requiresMfaSetup = true;
      } else if (aal?.currentLevel !== 'aal2') {
        requiresMfaVerify = true;
      }
    }

    return {
      user: {
        id: data.user.id,
        name: profile.name || data.user.email || 'Customer',
        role: profile.role || 'CUSTOMER',
        requiresMfaSetup,
        requiresMfaVerify,
      },
      csrfToken: '',
    } as T;
  }

  if (path === '/auth/forgot-password' && method === 'POST') {
    await sb.auth.resetPasswordForEmail(String(payload.email || '').trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { message: 'If an account exists for that email, a reset link has been sent.' } as T;
  }

  if (path === '/auth/reset-password' && method === 'POST') {
    const { error } = await sb.auth.updateUser({ password: String(payload.newPassword || '') });
    if (error) throw new ApiClientError(error.message, 400, 'RESET_ERROR');
    await sb.auth.signOut({ scope: 'others' }).catch(() => undefined);
    return { message: 'Password updated successfully. Other devices have been signed out.' } as T;
  }

  if (path === '/auth/verify-email' && method === 'POST') {
    const tokenHash = String(payload.tokenHash || payload.token || '');
    const type = (String(payload.type || 'email') as 'email' | 'signup' | 'magiclink');
    const code = String(payload.code || '');

    if (code) {
      const { error } = await sb.auth.exchangeCodeForSession(code);
      if (error) throw new ApiClientError(error.message, 400, 'VERIFY_ERROR');
      return { message: 'Email verified successfully. You may now sign in.' } as T;
    }
    if (tokenHash) {
      const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) throw new ApiClientError(error.message, 400, 'VERIFY_ERROR');
      return { message: 'Email verified successfully. You may now sign in.' } as T;
    }
    const { data: { user } } = await sb.auth.getUser();
    if (user?.email_confirmed_at) {
      return { message: 'Email verified successfully. You may now sign in.' } as T;
    }
    throw new ApiClientError('Verification token is missing or expired.', 400, 'VERIFY_MISSING');
  }

  if (path === '/auth/2fa/setup' && method === 'POST') {
    // Clean up any stale unverified TOTP factors before enrolling a fresh one
    const { data: existingFactors } = await sb.auth.mfa.listFactors();
    const staleUnverified = (existingFactors?.all ?? []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified'
    );
    for (const stale of staleUnverified) {
      await sb.auth.mfa.unenroll({ factorId: stale.id }).catch(() => undefined);
    }

    const { data, error } = await sb.auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'Zevora',
      friendlyName: `Zevora Admin ${Date.now().toString(36)}`,
    });
    if (error || !data) throw new ApiClientError(error?.message || '2FA setup failed', 400, 'MFA_ERROR');

    // Normalize Supabase SVG QR code data URI so browsers never truncate on `#` characters.
    let qrCode = '';
    const rawQr = data.totp.qr_code || '';
    if (rawQr.startsWith('data:image/svg+xml;utf-8,')) {
      const svgBody = rawQr.slice('data:image/svg+xml;utf-8,'.length);
      qrCode = svgBody.includes('<svg')
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgBody)}`
        : rawQr;
    } else if (rawQr.trim().startsWith('<svg')) {
      qrCode = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawQr)}`;
    } else if (rawQr) {
      qrCode = rawQr;
    }

    return {
      otpauthUrl: data.totp.uri,
      manualKey: data.totp.secret,
      qrCode,
      factorId: data.id,
    } as T;
  }

  if (path === '/auth/2fa/enable' && method === 'POST') {
    const cleanCode = String(payload.code || '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new ApiClientError('Enter the 6-digit code from your authenticator app.', 400, 'MFA_CODE_FORMAT');
    }

    const requestedFactorId = String(payload.factorId || '').trim();
    let targetFactorId = '';

    // `listFactors().totp` ONLY returns verified factors in @supabase/auth-js v2.
    // Newly enrolled (unverified) factors live in `listFactors().all`!
    const { data: factors, error: listErr } = await sb.auth.mfa.listFactors();
    if (listErr) {
      throw new ApiClientError(listErr.message || 'Unable to check authenticator factors.', 400, 'MFA_ERROR');
    }

    const allTotp = (factors?.all ?? []).filter((f) => f.factor_type === 'totp');
    const matchedById = requestedFactorId
      ? allTotp.find((f) => f.id === requestedFactorId)
      : undefined;

    if (matchedById) {
      targetFactorId = matchedById.id;
    } else {
      const latestUnverified = [...allTotp].reverse().find((f) => f.status === 'unverified');
      const latestVerified = [...allTotp].reverse().find((f) => f.status === 'verified');
      targetFactorId = latestUnverified?.id ?? latestVerified?.id ?? '';
    }

    if (!targetFactorId) {
      throw new ApiClientError('Run 2FA setup first.', 400, 'MFA_MISSING');
    }

    const { data: ch, error: chErr } = await sb.auth.mfa.challenge({ factorId: targetFactorId });
    if (chErr || !ch) {
      throw new ApiClientError(chErr?.message || 'Unable to start MFA challenge.', 400, 'MFA_ERROR');
    }
    const { error: vErr } = await sb.auth.mfa.verify({
      factorId: targetFactorId,
      challengeId: ch.id,
      code: cleanCode,
    });
    if (vErr) {
      const msg = vErr.message?.toLowerCase().includes('invalid')
        ? 'Invalid or expired 6-digit code. Check the latest code in your authenticator app and try again.'
        : vErr.message || 'Invalid authenticator code.';
      throw new ApiClientError(msg, 400, 'MFA_INVALID');
    }
    return { recoveryCodes: [], factorId: targetFactorId } as T;
  }

  if (path === '/privacy/my-data' && method === 'GET') {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new ApiClientError('Sign in to manage your privacy settings.', 401, 'UNAUTHENTICATED');
    const [profile, addrCount, orderCount, consents, requests] = await Promise.all([
      sb.from('profiles').select('name,email,phone,is_adult_confirmed').eq('id', user.id).single(),
      sb.from('addresses').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      sb.from('orders').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      sb.from('consents').select('id,purpose,granted,granted_at,withdrawn_at').eq('user_id', user.id).order('created_at', { ascending: false }),
      sb.from('data_requests').select('id,type,status,details,created_at').eq('user_id', user.id).order('created_at', { ascending: false }),
    ]);
    return {
      noticeVersion: '2026-12-27-v1',
      grievanceOfficer: { name: 'Zevora Grievance Officer', email: 'privacy@zevora.example' },
      retentionPolicy: {
        unusedUploadsHours: 24,
        orderPhotosAfterDeliveryDays: 45,
        securityLogsDays: 400,
        statutoryOrderRecordsYears: 8,
      },
      profile: profile.data
        ? {
            name: profile.data.name,
            email: profile.data.email,
            phone: profile.data.phone,
            adultConfirmed: profile.data.is_adult_confirmed,
          }
        : null,
      savedAddressCount: addrCount.count ?? 0,
      orderCount: orderCount.count ?? 0,
      consents: (consents.data ?? []).map((c) => ({
        id: c.id,
        purpose: c.purpose,
        granted: c.granted,
        grantedAt: c.granted_at,
        withdrawnAt: c.withdrawn_at,
      })),
      requests: (requests.data ?? []).map((r) => ({
        id: r.id,
        type: r.type,
        status: r.status,
        details: r.details,
        createdAt: r.created_at,
      })),
      note: 'Recipient details are used solely for hamper delivery and never for marketing.',
    } as T;
  }

  if (path === '/privacy/export' && method === 'POST') {
    const { data, error } = await sb.functions.invoke('privacy-export');
    if (error) throw new ApiClientError(error.message, 400, 'EXPORT_ERROR');
    return data as T;
  }

  if (path === '/privacy/consents/withdraw' && method === 'POST') {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new ApiClientError('Unauthorized', 401, 'UNAUTHENTICATED');
    const { error } = await sb.from('consents').insert({
      user_id: user.id,
      notice_version: '2026-12-27-v1',
      purpose: 'MARKETING',
      granted: false,
      withdrawn_at: new Date().toISOString(),
    });
    if (error) throw new ApiClientError(error.message, 400, 'CONSENT_ERROR');
    return { message: 'Marketing consent withdrawn.' } as T;
  }

  if ((path === '/privacy/complaints' || path === '/privacy/correction') && method === 'POST') {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new ApiClientError('Unauthorized', 401, 'UNAUTHENTICATED');
    const { error } = await sb.from('data_requests').insert({
      user_id: user.id,
      type: path.endsWith('complaints') ? 'COMPLAINT' : 'CORRECTION',
      details: String(payload.details || ''),
    });
    if (error) throw new ApiClientError(error.message, 400, 'REQUEST_ERROR');
    return { ok: true } as T;
  }

  if (path === '/privacy/delete-account' && method === 'POST') {
    const { data: { user } } = await sb.auth.getUser();
    if (!user?.email) throw new ApiClientError('Sign in first.', 401, 'UNAUTHENTICATED');
    if (payload.password) {
      const { error: reauthErr } = await sb.auth.signInWithPassword({
        email: user.email,
        password: String(payload.password),
      });
      if (reauthErr) {
        throw new ApiClientError('Incorrect password. Please re-enter your password to confirm deletion.', 401, 'REAUTH_FAILED');
      }
    }
    const { data, error } = await sb.functions.invoke('privacy-delete-account', {
      body: { acknowledgeRetention: Boolean(payload.acknowledgeRetention) },
    });
    if (error) throw new ApiClientError(error.message, 400, 'DELETE_ERROR');
    await sb.auth.signOut();
    return data as T;
  }

  if (path.startsWith('/admin/audit-logs') && method === 'GET') {
    const { data, error } = await sb
      .from('audit_logs')
      .select('id,actor_role,action,resource_type,resource_id,metadata_redacted,created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw new ApiClientError(error.message, 403, 'AUDIT_ERROR');
    return {
      items: (data ?? []).map((r) => ({
        id: r.id,
        actorRole: r.actor_role,
        action: r.action,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        metadataRedacted: r.metadata_redacted,
        createdAt: r.created_at,
      })),
    } as T;
  }

  throw new ApiClientError(`Unsupported route: ${method} ${path}`, 404, 'NOT_FOUND');
}
