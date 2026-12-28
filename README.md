# Zevora — Customised Gift Hamper Platform

> **"#someone's love language, packed with love"**

Simple, secure, affordable gift-ordering web app built on **React + Netlify + Supabase**.
No Redis, no separate backend server, no Docker, no ClamAV, no duplicate S3 storage.

## Simple Tech Stack
| Component | Technology |
|---|---|
| Frontend & Styling | Existing React 18 + Vite + TypeScript + Tailwind CSS (`apps/web`) |
| Hosting | **Netlify** (`netlify.toml`) |
| Database | **Supabase PostgreSQL** (`ap-south-1` Mumbai) with **Row Level Security (RLS)** |
| Authentication | **Supabase Auth** (Email verify, password reset, Admin MFA/TOTP) |
| File Storage | **Supabase Storage** (private `zevora-uploads` bucket, 5 MB, JPEG/PNG/WebP only) |
| Server Logic | **Supabase SQL RPCs + Edge Functions** (`supabase/`) |
| Rate Limiting | PostgreSQL `rate_limits` table + atomic RPC (no Redis!) |

## Structure
- **`apps/web`** — Unchanged React storefront & Admin Studio PWA (`src/services/apiClient.ts` talks cleanly to Supabase when env vars are set).
- **`packages/shared`** — Canonical enums, integer paise & IST helpers, order state machine, and exact `CATALOG_SEED`.
- **`supabase/`** — Ready-to-run PostgreSQL migrations, RLS policies, private storage bucket rules, server-side RPCs, catalog seed, and Edge Functions (`validate-upload`, `privacy-export`, `privacy-delete-account`).

## Quick Local Run
```bash
npm install
npm run build:shared
npm run dev:web     # http://localhost:5173
```

To connect your Supabase project locally, create `apps/web/.env.local` (never commit it!):
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) for the easy click-by-click setup on **Supabase + Netlify**, and [SECURITY.md](./SECURITY.md) for RLS, payment safety, and privacy controls.
