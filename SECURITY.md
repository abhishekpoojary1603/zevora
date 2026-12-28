# Zevora Security Guide (Simplified Netlify + Supabase Stack)

Even with a simple 2-service stack (**Netlify + Supabase**), Zevora keeps strong, production-grade security controls:

| Control | How It Is Enforced |
|---|---|
| **Row Level Security (RLS)** | Enabled on **every** public table (`20261228000000_init_zevora.sql`). Customers can read/edit only their own rows (`auth.uid() = user_id`). Public sees active catalog only. |
| **Admin & Staff Protection** | `profiles.role` cannot be escalated by users on signup or profile update. Admin actions verify `public.is_admin()` server-side inside SQL RPCs & RLS. Supabase Auth supports mandatory TOTP MFA on `/admin/2fa`. |
| **Server-Side Pricing & Stock Safety** | `create_order_atomic` calculates all integer paise totals directly from DB rows (ignoring browser prices), enforces add-on rules, checks `idempotency_key`, and reserves stock atomically (`reserved_qty <= on_hand_qty`). |
| **Payment Safety** | Static UPI QR orders stay `VERIFICATION_PENDING` until an admin confirms the bank credit (`p_bank_checked = true`). Global unique `utr_hash` blocks reused UTRs. If Razorpay is added later, verify HMAC signatures strictly inside a server Edge Function with `RAZORPAY_KEY_SECRET` kept in Supabase Secrets. |
| **Private File Uploads** | Private `zevora-uploads` bucket (`public = false`), 5 MB max, `image/jpeg`, `image/png`, `image/webp` only (no SVG), owner-folder RLS (`<uid>/...`), plus `validate-upload` Edge Function magic-byte inspection. |
| **Rate Limiting (No Redis)** | PostgreSQL `rate_limits` table + `check_rate_limit()` RPC caps order, payment, upload, and DPDP data-export bursts. |
| **Append-Only Audit & Stock Logs** | DB triggers prevent any `UPDATE` or `DELETE` on `audit_logs` and `stock_movements`. |
| **Private Keys Stay Server-Side** | Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist in Netlify. `SUPABASE_SERVICE_ROLE_KEY` never leaves Supabase Edge Functions. |
| **Frontend Security Headers** | Enforced via [netlify.toml](./netlify.toml) (`HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`). |
| **DPDP Privacy** | 18+ confirmation + plain-language notice + separate optional unticked marketing consent at signup; `/privacy-settings` export, correction, 1-click withdrawal, complaints & anonymised deletion via Edge Functions. |

See [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md) for CERT-In (6h) and DPDP Board (72h) breach reporting steps.
