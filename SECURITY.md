# Zevora Security & Deployment Guide

## OWASP Top 10:2025 Alignment Matrix

| Category | Implemented Control |
|---|---|
| **A01 Broken Access Control** | Deny-by-default global `SessionAuthGuard`, per-endpoint role checks (`CUSTOMER`/`STAFF`/`ADMIN`), strict `ownerId`/`userId` checks (returning generic `404` on foreign IDs), `STAFF` least-privilege order projection (price-free packing slips). |
| **A02 Security Misconfiguration** | `helmet` (HSTS in prod, strict CSP `default-src 'none'`, referrer policy), exact `CORS_ORIGINS` allowlist, OpenAPI disabled in prod (`ENABLE_OPENAPI=false`), env fails closed if prod flags are insecure (`env.config.ts`). |
| **A03 Supply Chain Failures** | Committed lockfile, pinned exact versions in `apps/api/package.json`, no SVG parser / bypassed vulnerable multipart parser (`multer@1.x` avoided by raw binary streaming capped at 5 MB). Run `npm audit` and secret scanning in CI. |
| **A04 Cryptographic Failures** | TLS 1.3 in transit (prod edge), encryption at rest (India region DB/S3), AES-256-GCM field-level encryption with versioned key prefix for phones, addresses, UTRs & TOTP secrets, HMAC-SHA256 blind indexes, keys kept outside DB. |
| **A05 Injection** | Parameterised Prisma queries only, strict Zod `.strict()` schemas (rejects unknown fields), React output escaping, CSP, image re-encoding via `sharp`. |
| **A06 Insecure Design** | Written threat model (see architecture plan), static QR never auto-verifies, global unique `utr_hash`, fresh TOTP required to swap QR, server-side integer paise pricing, atomic conditional stock reservation. |
| **A07 Authentication Failures** | Argon2id (64 MiB), min 10-char password + breached/common check, `HttpOnly`/`Secure`/`SameSite=Lax` sessions, per-session CSRF token, session ID rotation on login, idle & absolute TTLs, revoke-all on password reset/block, Redis IP+account rate limiting + progressive delay, mandatory TOTP 2FA + single-use recovery codes for `ADMIN`/`STAFF`, one-time CLI admin bootstrap (`create-admin.ts`). |
| **A08 Integrity Failures** | Versioned SQL migrations + DB `CHECK` constraints, append-only DB triggers on `audit_logs` & `stock_movements`, `Idempotency-Key` on orders & payments. |
| **A09 Logging & Alerting** | Structured JSON security logger (`common/logger.ts`) redacts passwords, tokens, TOTP codes, full phones, addresses, UTRs & cookies; `audit_logs` append-only table retained `>= 365 days`. |
| **A10 Exceptional Conditions** | Fail-closed ClamAV/Redis/env validation, DB `Serializable` transactions with rollback, generic client error envelope with `requestId` (zero stack leaks in prod). |

---

## Daily Encrypted Backups & Tested Restore Procedure
1. **Schedule (daily, India region, separate account/bucket):**
   ```bash
   pg_dump "$MIGRATION_DATABASE_URL" -Fc | age -r "$BACKUP_PUBLIC_KEY" > "backups/zevora-$(date -u +%F).dump.age"
   ```
2. **Upload** encrypted `.dump.age` to a separate off-host India-region backup bucket with Object Lock / versioning (`35-day` retention per `retention.config.ts`).
3. **Monthly restore drill:** Decrypt to an isolated staging database (`age -d -i "$KEY" ... | pg_restore -d staging_zevora`), verify row counts & run smoke checks, then securely wipe staging.

---

## Production Hosting Checklist (India Region)
- Pin compute, PostgreSQL, Redis, S3 bucket, backups, and log sinks to an **Indian region** (e.g., Mumbai `ap-south-1` / Hyderabad `ap-south-2`).
- Place PostgreSQL & Redis inside a **private subnet** with **no public IP / no internet exposure**.
- Run migrations with `zevora_migrator`, then apply `apps/api/prisma/sql/create_app_role.sql` and run the API strictly as `zevora_app`.
- Put a TLS 1.3 reverse proxy (ALB / Nginx / Caddy) in front with `COOKIE_SECURE=true`, `NODE_ENV=production`, `ENABLE_OPENAPI=false`, and `CLAMAV_ENABLED=true`.
- Enable GitHub/CI checks: `npm ci`, `npm audit --omit=dev`, secret scanning (e.g. Gitleaks), and static analysis (e.g. Semgrep).
