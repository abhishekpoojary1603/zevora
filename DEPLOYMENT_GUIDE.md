# Zevora — Simple Deployment Guide (Netlify + Supabase, ₹0 to Start)

Everything runs cleanly on just **two free services**: **Netlify** (website) and **Supabase** (database, login, file storage, server functions).

---

## Step 1: Create Your Free Supabase Project (Mumbai, India)
1. Sign in to [supabase.com](https://supabase.com) → **New project**.
2. Name: `zevora` · Region: **South Asia (Mumbai `ap-south-1`)**.
3. Save the database password safely in your password manager (never in Git or chat).

## Step 2: Run the 3 SQL Files (One Time)
Inside **Supabase Dashboard → SQL Editor → New query**, paste and run each file **in order**:
1. [`supabase/migrations/20261228000000_init_zevora.sql`](./supabase/migrations/20261228000000_init_zevora.sql) — Creates all tables, constraints, append-only audit triggers, **Row Level Security (RLS)** on every table, and the private **`zevora-uploads`** bucket (5 MB max, JPEG/PNG/WebP only).
2. [`supabase/migrations/20261228000001_rpc_functions.sql`](./supabase/migrations/20261228000001_rpc_functions.sql) — Adds server-side order pricing, atomic stock reservation, unique UTR payment submission, cancellation, admin payment approval, and Postgres rate limiting.
3. [`supabase/seed.sql`](./supabase/seed.sql) — Seeds the exact 4 collections, 12 hampers (integer paise), 24 products, inventory, and add-on rules.

## Step 3: Deploy the 3 Edge Functions *(Optional CLI step)*
Using the Supabase CLI (`supabase login` → `supabase link --project-ref <REF>`):
```bash
supabase functions deploy validate-upload
supabase functions deploy privacy-export
supabase functions deploy privacy-delete-account
```
*(No extra secrets needed—Supabase automatically provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` strictly inside Edge Functions.)*

## Step 4: Promote Your First Admin Account (One Time)
1. Sign up on your Zevora website with your friend's email.
2. In **Supabase SQL Editor**, run once:
   ```sql
   UPDATE public.profiles SET role = 'ADMIN' WHERE email = 'YOUR_FRIEND_EMAIL';
   ```
3. Log in to Zevora → `/admin/2fa` and enable authenticator-app 2FA!

## Step 5: Connect Netlify to Supabase
1. In **Supabase → Project Settings → API**, copy:
   - **Project URL**
   - **anon public key** *(safe for browser because RLS is enabled! Never copy `service_role` into Netlify!)*
2. In **Netlify → Site settings → Environment variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Trigger a fresh deploy (**Clear cache and deploy site**).

---

## Optional Future Additions
- **Razorpay + Cash on Delivery:** `payments.provider` already supports adding `'RAZORPAY'` (verify HMAC signature inside a new Edge Function using `RAZORPAY_KEY_SECRET` stored strictly in Supabase Secrets) and `'COD'`.
- **Custom Domain (`zevora.in`):** Attach directly in Netlify → Domain management (free HTTPS).
- **Real Payment QR:** Drop `apps/web/public/assets/payment-qr.png` or upload via Admin Studio once configured.
