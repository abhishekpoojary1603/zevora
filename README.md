# Zevora — Customised Gift Hamper Platform (Monorepo)

> **"#someone's love language, packed with love"**

Security-first, DPDP-ready gift hamper ordering platform for customers in India.

## Structure
- **`packages/shared`** — Canonical enums, integer paise & IST helpers, order state machine, and exact `CATALOG_SEED`.
- **`apps/web`** — React 18 + Vite + TypeScript + Tailwind CSS + Framer Motion storefront & Admin Studio PWA.
- **`apps/api`** — NestJS + Prisma + PostgreSQL + Redis + private S3-compatible uploads API under `/api/v1`.
- **`docker-compose.yml`** — Local dev infrastructure (PostgreSQL 16, Redis 7, private MinIO S3, ClamAV, Mailpit — all bound to `127.0.0.1`).
- **`SECURITY.md`** — OWASP Top 10:2025 matrix, backup/restore steps, and Indian-region production checklist.
- **`INCIDENT_RESPONSE.md`** — CERT-In (6-hour) and DPDP Breach / Board (72-hour) response runbook.

---

## Quick Start (Local Development)
> **Prerequisites:** Node.js `>= 20`, npm, and Docker Desktop (for PostgreSQL, Redis, MinIO, ClamAV & Mailpit).

```bash
# 1. Copy env template and fill local dev values (never commit .env!)
cp .env.example .env

# 2. Start local backing services
docker compose up -d

# 3. Install workspace dependencies & build shared package
npm install
npm run build:shared
npm run prisma:generate

# 4. Run database migrations, apply least-privilege role, and seed catalog
npm run prisma:migrate:deploy --workspace=@zevora/api
# Then apply apps/api/prisma/sql/create_app_role.sql via psql as migrator
npm run prisma:seed

# 5. Bootstrap first Admin account (NO public admin signup, NO default password!)
# Set ADMIN_EMAIL, ADMIN_NAME, ADMIN_PHONE, ADMIN_PASSWORD in your shell env first:
npm run create-admin --workspace=@zevora/api

# 6. Run automated tests
npm test --workspace=@zevora/api

# 7. Start backend & frontend in separate terminals
npm run dev:api   # http://127.0.0.1:4000/api/v1 (OpenAPI docs at /api/v1/docs in dev only)
npm run dev:web   # http://localhost:5173
```

---

## Exact Catalogue Prices (Stored in Integer Paise)
| Collection | Min | Premium | Luxury |
|---|---:|---:|---:|
| Gentleman's Affair | ₹1,000 | ₹1,500 | ₹2,000 |
| Girls' Self Love | ₹600 | ₹800 | ₹1,000 |
| A Rose and Petals | ₹600 | ₹800 | ₹1,000 |
| Daisy Treatment | ₹400 | ₹600 | ₹800 |

- **Add-ons:** Resin Art (`₹250`, all collections), Mystery Box (`₹199`, all except Gentleman's Affair), Doll (`₹249`, Daisy Treatment only).
- **Payment QR:** Supply your real UPI QR via Admin Studio (`/admin` with fresh 2FA code) or `apps/web/public/assets/payment-qr.png` (placeholder shown until supplied).

---

## Honest Status of This Local Environment
- Docker, PostgreSQL, and Redis are **not installed** on this development machine. Therefore:
  - Full live database migrations, seeding, Redis rate-limit integration tests, ClamAV scans, and MinIO presigned-URL tests are ready to execute as soon as Docker Desktop (or a dev DB/Redis URL in `.env`) is available.
  - All TypeScript builds (`@zevora/shared`, `@zevora/api`, `apps/web`), Prisma schema validation, client generation, and the Jest security/business-rule unit suite run cleanly locally.
