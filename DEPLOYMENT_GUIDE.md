# Zevora — GitHub Handover & Deployment Guide

Follow these steps to push Zevora to **your friend's GitHub repository** and deploy cleanly—without ever committing secrets or passwords.

---

## Step 1: Create an Empty GitHub Repo
On **your friend's GitHub account**:
1. Click **New Repository** → name it `zevora` (choose **Private** recommended while setting up).
2. **Do NOT** add a README, `.gitignore`, or license (this project already has them).
3. Copy the repository URL (e.g., `https://github.com/<friend-username>/zevora.git`).
4. *(If pushing from your account, ask your friend to add you as a Collaborator under Settings → Collaborators.)*

---

## Step 2: Push the Code From Your Computer
Open **PowerShell** inside `C:\Users\laxmi\.gemini\antigravity\scratch\zevora` and run:

```powershell
# Confirm NO .env or secret files are staged!
git status

# Connect your friend's repo (replace with the real URL)
git remote add origin https://github.com/<friend-username>/zevora.git

# Push everything to GitHub
git branch -M main
git push -u origin main
```

> **Verify before pushing:** Make sure `.env` is **never** pushed (it is already ignored in `.gitignore`). Only `.env.example` belongs in Git.

---

## Step 3: Deploy Frontend (`apps/web`) on Netlify (Free Tier)
1. Your friend signs in to [Netlify](https://app.netlify.com/) with **GitHub**.
2. Click **Add new site → Import an existing project → GitHub** → pick `zevora`.
3. Netlify reads the root [`netlify.toml`](./netlify.toml) automatically:
   - **Build command:** `npm run build:shared && npm run build:web`
   - **Publish directory:** `apps/web/dist`
   - **Node version:** `22`
4. Optional env var in **Site settings → Environment variables**:
   - `VITE_API_BASE_URL` → set to `https://api.zevora.in/api/v1` *once* the backend is live.
5. Click **Deploy site**. You'll immediately get a free HTTPS link (and can attach your friend's custom domain like `zevora.in` later).

> **Note:** On Netlify alone, the storefront browsing, splash animation, collections, hamper builder, add-ons, and cart preview all work right away. Backend-connected actions (real login/signup, email verification, password reset, DPDP export/deletion, 2FA, live audit logs) go live after **Step 4**.

---

## Step 4: Deploy Backend & Database (Indian Region, When Ready for Real Orders)
1. **PostgreSQL (Mumbai `ap-south-1`):** Create a project on **Supabase** (or AWS RDS Mumbai). Copy the connection string into your backend host's env vars as `MIGRATION_DATABASE_URL`.
2. **Redis (Mumbai `ap-south-1`):** Create a database on **Upstash**. Copy URL as `REDIS_URL`.
3. **Private S3 File Storage (India region):** Create a **private** bucket (no public read!) on **AWS S3 Mumbai** or **Cloudflare R2** (confirm India residency for DPDP).
4. **Backend API (`apps/api`):** Deploy using [`apps/api/Dockerfile`](./apps/api/Dockerfile) on a Mumbai/Bangalore VM (e.g., AWS Lightsail Mumbai, DigitalOcean Bangalore, or Oracle Cloud Always Free Mumbai) behind HTTPS at `api.zevora.in`.
5. **Set ALL Environment Variables** from [`.env.example`](./.env.example) directly in your hosting dashboard / Secrets Manager (never paste them in Git or chat):
   - `NODE_ENV=production`
   - `COOKIE_SECURE=true`
   - `ENABLE_OPENAPI=false`
   - `CLAMAV_ENABLED=true`
   - `CORS_ORIGINS=https://zevora.in` *(exact domain, never `*`)*
   - `PUBLIC_WEB_URL=https://zevora.in`
   - `FIELD_ENCRYPTION_KEY_V1`, `HMAC_INDEX_SECRET`, `CSRF_SECRET` *(generate fresh 64-hex random keys!)*
   - `DATABASE_URL` *(using least-privilege `zevora_app` role)*, `REDIS_URL`, `S3_*`, `SMTP_*`, `GRIEVANCE_OFFICER_*`
6. **Run migrations & create first Admin once:**
   ```bash
   npm run prisma:migrate:deploy --workspace=@zevora/api
   # Apply apps/api/prisma/sql/create_app_role.sql via psql
   npm run prisma:seed
   # Set ADMIN_EMAIL, ADMIN_NAME, ADMIN_PHONE, ADMIN_PASSWORD in your shell env (never chat!)
   npm run create-admin --workspace=@zevora/api
   ```

---

## Step 5: Checklist Before Taking Real Customer Money
- [ ] Upgrade & re-verify the `npm audit --omit=dev` advisories
- [ ] Finish connecting remaining storefront pages (`catalog`, `cart`, `checkout`, `orders`, `admin`) exclusively to `/api/v1` (removing mock fallbacks)
- [ ] Run live DB/Redis/ClamAV end-to-end tests (last-item race, IDOR, duplicate UTR, login throttling)
- [ ] Upload real UPI payment QR (with fresh Admin 2FA)
- [ ] Fill real Grievance Officer / CERT-In contacts & get legal review for `/privacy`, `/terms`, `/shipping-refunds`
- [ ] Enable 2FA on GitHub, Netlify, cloud hosting, domain registrar, email & Zevora Admin
- [ ] Verify automated daily encrypted database backups + one test restore
