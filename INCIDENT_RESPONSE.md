# Zevora Incident Response Runbook

> **Priority:** Protect customer safety, contain exposure quickly, preserve evidence, and meet Indian regulatory reporting deadlines.
> Replace `[PLACEHOLDER]` fields before going live.

---

## 1. Key Contacts (Replace Before Launch)
| Role | Contact |
|---|---|
| Primary Security Lead / Owner | `[PLACEHOLDER_NAME]` · `security@zevora.example` |
| Data Protection / Grievance Officer | `[PLACEHOLDER_NAME]` · `privacy@zevora.example` |
| Hosting / DB Emergency Support (India region) | `[PLACEHOLDER_PROVIDER_SUPPORT_LINK]` |
| Legal Counsel | `[PLACEHOLDER_LEGAL_COUNSEL]` |
| **CERT-In** (Indian Computer Emergency Response Team) | https://www.cert-in.org.in/ · `incident@cert-in.org.in` |
| **Data Protection Board of India** (DPDP Act 2023) | `[OFFICIAL_PORTAL_URL_ONCE_NOTIFIED]` |

---

## 2. Regulatory Reporting Timelines
1. **CERT-In — Within 6 Hours of Noticing a Cyber Incident:**
   Report qualifying incidents (unauthorised access, data breach, compromised credentials, ransomware, payment QR tampering, malware/service disruption) to CERT-In within **6 hours** of detection or being notified. Preserve relevant logs for **at least 180 days** (Zevora retains security/audit logs for `>= 365 days`, default `400 days`).
2. **DPDP Act 2023 & Rules 2025 (Full Duties From 13 May 2027):**
   - Notify **affected customers** and the **Data Protection Board of India** of any personal data breach **without delay** (clear plain-language summary of what happened, likely impact, containment steps, and Grievance Officer contact).
   - Submit a **detailed report to the Board within 72 hours** of becoming aware of the breach (root cause, affected count, timeline, mitigation measures, and safeguards added).

---

## 3. Response Steps

### Step 1 — Detect & Triage (0–30 min)
- Watch structured security logs for spikes in:
  - `auth.login_failed`, `auth.login_rate_limited`, `auth.2fa_failed`
  - `settings.payment_qr_updated` or `settings.qr_change_denied_bad_2fa`
  - `upload.malware_blocked`
  - `privacy.data_exported` bursts
  - `payment.approved` outside business hours
- Open an incident ticket and record UTC + IST discovery timestamps immediately (starts the **6h CERT-In** and **72h DPDP** clocks).

### Step 2 — Contain
- **Suspected compromised admin/staff account:**
  1. Set user `status = 'BLOCKED'` in PostgreSQL (or via Admin API).
  2. Revoke all active sessions for that user:
     ```sql
     UPDATE sessions SET revoked_at = NOW() WHERE user_id = '<USER_UUID>' AND revoked_at IS NULL;
     ```
  3. If `payment_qr` may have been swapped: restore the last known-good QR asset immediately and verify recent orders against your bank statement.
- **Suspected system-wide session/token leak:** Revoke **all** active sessions globally (`UPDATE sessions SET revoked_at = NOW() WHERE revoked_at IS NULL;`).

### Step 3 — Rotate Secrets & Keys
- Rotate secrets inside your **Indian-region Secrets Manager / KMS** (never paste keys in chat or commit to Git):
  - `HMAC_INDEX_SECRET`, `CSRF_SECRET`
  - `DATABASE_URL` (`zevora_app` password) and `MIGRATION_DATABASE_URL`
  - `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`, `SMTP_PASS`
  - Introduce `FIELD_ENCRYPTION_KEY_V2`, re-encrypt `*_enc` columns in a controlled batch job, update `ACTIVE_ENCRYPTION_KEY_VERSION=2`, then retire `V1`.

### Step 4 — Preserve Evidence & Audit Logs
- Export read-only snapshots of `audit_logs`, reverse-proxy access logs, and app logs for the incident window into an isolated write-once bucket before restarting services.

### Step 5 — Restore From Verified Encrypted Backup
1. Provision a clean isolated PostgreSQL instance in the Indian region.
2. Decrypt and restore the latest known-good daily encrypted backup (`pg_restore`).
3. Verify table counts, `audit_logs` integrity, and recent payment UTR records against bank statements before switching traffic back.

### Step 6 — Post-Incident Review
- Complete root-cause analysis within 7 days, add regression tests under `apps/api/test/`, and update `SECURITY.md`.
