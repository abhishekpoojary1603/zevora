-- ============================================================================
-- Zevora Supabase Schema, Constraints, Triggers, RLS & Private Storage Bucket
-- Run in Supabase SQL Editor or via `supabase db push`.
-- Money stored strictly as INTEGER PAISE. Times stored strictly in UTC.
-- NO destructive statements. Safe to apply on a fresh project.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN CREATE TYPE "user_role" AS ENUM ('CUSTOMER', 'STAFF', 'ADMIN'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'BLOCKED', 'DELETED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "hamper_tier" AS ENUM ('MIN', 'PREMIUM', 'LUXURY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "addon_code" AS ENUM ('RESIN_ART', 'MYSTERY_BOX', 'DOLL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "stock_movement_type" AS ENUM ('RESERVE', 'RELEASE', 'FULFIL', 'RESTOCK', 'ADJUST'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "order_status" AS ENUM (
  'PENDING_PAYMENT',
  'VERIFICATION_PENDING',
  'PAYMENT_VERIFIED',
  'PAYMENT_REJECTED',
  'BEING_CRAFTED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "payment_status" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "upload_purpose" AS ENUM ('RESIN_ART', 'PAYMENT_SCREENSHOT', 'FEEDBACK_PHOTO', 'QR_CONFIG'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "consent_purpose" AS ENUM ('ACCOUNT_DELIVERY', 'MARKETING', 'AGE_18_CONFIRMATION'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "data_request_type" AS ENUM ('ACCESS', 'EXPORT', 'CORRECTION', 'DELETION', 'COMPLAINT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "data_request_status" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "feedback_stage" AS ENUM ('CONFIRMATION', 'DELIVERED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- Helper functions for RLS (SECURITY DEFINER prevents recursion)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.updated_at_trigger()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted.', TG_TABLE_NAME, TG_OP;
END;
$$;

-- ============================================================================
-- Profiles (linked 1:1 with Supabase auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL DEFAULT '',
  role public.user_role NOT NULL DEFAULT 'CUSTOMER',
  status public.user_status NOT NULL DEFAULT 'ACTIVE',
  is_adult_confirmed BOOLEAN NOT NULL DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND status = 'ACTIVE';
$$;

CREATE OR REPLACE FUNCTION public.current_user_status()
RETURNS public.user_status LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT status FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.current_user_role() = 'ADMIN', false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.current_user_role() IN ('STAFF', 'ADMIN'), false);
$$;

-- Automatically create a CUSTOMER profile when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_adult_confirmed BOOLEAN := LOWER(COALESCE(NEW.raw_user_meta_data->>'adultConfirmed', '')) IN ('true', 't', '1');
  v_account_notice BOOLEAN := LOWER(COALESCE(NEW.raw_user_meta_data->>'accountNoticeAccepted', '')) IN ('true', 't', '1');
  v_marketing BOOLEAN := LOWER(COALESCE(NEW.raw_user_meta_data->>'marketingConsent', '')) IN ('true', 't', '1');
BEGIN
  INSERT INTO public.profiles (id, name, email, phone, role, is_adult_confirmed)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1)),
    LOWER(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    'CUSTOMER', -- Never allow role escalation from client signup metadata
    v_adult_confirmed
  )
  ON CONFLICT (id) DO NOTHING;

  -- Record initial DPDP consents if supplied at signup
  IF v_adult_confirmed THEN
    INSERT INTO public.consents (user_id, notice_version, purpose, granted)
    VALUES (NEW.id, '2026-12-27-v1', 'AGE_18_CONFIRMATION', true);
  END IF;
  IF v_account_notice THEN
    INSERT INTO public.consents (user_id, notice_version, purpose, granted)
    VALUES (NEW.id, '2026-12-27-v1', 'ACCOUNT_DELIVERY', true);
  END IF;
  INSERT INTO public.consents (user_id, notice_version, purpose, granted, withdrawn_at)
  VALUES (
    NEW.id,
    '2026-12-27-v1',
    'MARKETING',
    v_marketing,
    CASE WHEN v_marketing THEN NULL ELSE NOW() END
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- Addresses
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label VARCHAR(40) NOT NULL,
  recipient_name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  line1 VARCHAR(200) NOT NULL,
  line2 VARCHAR(200),
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  pin_code VARCHAR(6) NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS addresses_user_id_idx ON public.addresses (user_id);

-- ============================================================================
-- Catalogue (All prices in INTEGER PAISE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  tagline VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  float_delay DOUBLE PRECISION NOT NULL DEFAULT 0,
  float_duration DOUBLE PRECISION NOT NULL DEFAULT 5.5,
  mood_config JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hampers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE RESTRICT,
  tier public.hamper_tier NOT NULL,
  name VARCHAR(40) NOT NULL,
  subtitle VARCHAR(120) NOT NULL,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  product_count INTEGER NOT NULL CHECK (product_count >= 1),
  badge VARCHAR(40),
  highlights JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (collection_id, tier)
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  ref_price_paise INTEGER NOT NULL CHECK (ref_price_paise >= 0),
  image_path VARCHAR(255) NOT NULL,
  preview_area VARCHAR(20) NOT NULL DEFAULT 'center',
  allow_name BOOLEAN NOT NULL DEFAULT true,
  name_max_length INTEGER NOT NULL DEFAULT 12 CHECK (name_max_length BETWEEN 0 AND 40),
  allow_note BOOLEAN NOT NULL DEFAULT true,
  note_max_length INTEGER NOT NULL DEFAULT 60 CHECK (note_max_length BETWEEN 0 AND 240),
  color_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hamper_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hamper_id UUID NOT NULL REFERENCES public.hampers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hamper_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code public.addon_code NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  tagline VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  sort_order INTEGER NOT NULL DEFAULT 1,
  image_path VARCHAR(255),
  allow_name BOOLEAN NOT NULL DEFAULT false,
  name_max_length INTEGER NOT NULL DEFAULT 0,
  allow_upload BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.addon_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  addon_id UUID NOT NULL REFERENCES public.addons(id) ON DELETE CASCADE,
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  allowed_variants JSONB,
  allowed_characters JSONB,
  allowed_colors JSONB,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (addon_id, collection_id)
);

-- Inventory & append-only movements
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  on_hand_qty INTEGER NOT NULL DEFAULT 0 CHECK (on_hand_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (reserved_qty <= on_hand_qty)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id UUID NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
  order_id UUID,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  type public.stock_movement_type NOT NULL,
  delta INTEGER NOT NULL,
  reason VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Cart, Wishlist & Uploads
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hamper_id UUID NOT NULL REFERENCES public.hampers(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 20),
  customisation JSONB NOT NULL,
  selected_addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cart_items_user_id_idx ON public.cart_items (user_id);

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hamper_id UUID NOT NULL REFERENCES public.hampers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, hamper_id)
);

CREATE TABLE IF NOT EXISTS public.uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_id UUID,
  purpose public.upload_purpose NOT NULL,
  storage_path VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(40) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- ============================================================================
-- Orders, Snapshots, Payments & Feedback
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(32) NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  status public.order_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  subtotal_paise INTEGER NOT NULL CHECK (subtotal_paise >= 0),
  delivery_fee_paise INTEGER NOT NULL CHECK (delivery_fee_paise >= 0),
  total_paise INTEGER NOT NULL CHECK (total_paise = subtotal_paise + delivery_fee_paise),
  delivery_snapshot JSONB NOT NULL,
  delivery_city VARCHAR(80) NOT NULL,
  delivery_state VARCHAR(80) NOT NULL,
  delivery_pin_code VARCHAR(6) NOT NULL CHECK (delivery_pin_code ~ '^[0-9]{6}$'),
  delivery_date DATE NOT NULL,
  hide_price_from_recipient BOOLEAN NOT NULL DEFAULT true,
  payment_method VARCHAR(30) NOT NULL DEFAULT 'STATIC_UPI_QR',
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_user_id_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON public.orders (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  hamper_id UUID NOT NULL REFERENCES public.hampers(id) ON DELETE RESTRICT,
  collection_name VARCHAR(100) NOT NULL,
  hamper_name VARCHAR(140) NOT NULL,
  tier VARCHAR(20) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  unit_base_paise INTEGER NOT NULL CHECK (unit_base_paise >= 0),
  unit_addons_paise INTEGER NOT NULL CHECK (unit_addons_paise >= 0),
  line_total_paise INTEGER NOT NULL CHECK (line_total_paise = (unit_base_paise + unit_addons_paise) * quantity),
  customisation_snapshot JSONB NOT NULL,
  addons_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  provider VARCHAR(40) NOT NULL DEFAULT 'STATIC_UPI_QR',
  utr_hash VARCHAR(128) UNIQUE,
  utr_last4 VARCHAR(4),
  external_ref VARCHAR(128),
  screenshot_upload_id UUID REFERENCES public.uploads(id) ON DELETE SET NULL,
  status public.payment_status NOT NULL DEFAULT 'PENDING',
  reviewed_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_reason VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(600) NOT NULL,
  photo_upload_id UUID REFERENCES public.uploads(id) ON DELETE SET NULL,
  stage public.feedback_stage NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- DPDP Privacy, Postgres Rate Limits (No Redis!) & Append-Only Audit Logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notice_version VARCHAR(40) NOT NULL,
  purpose public.consent_purpose NOT NULL,
  granted BOOLEAN NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.data_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  type public.data_request_type NOT NULL,
  status public.data_request_status NOT NULL DEFAULT 'OPEN',
  details VARCHAR(1000) NOT NULL,
  resolution_note VARCHAR(1000),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role VARCHAR(20) NOT NULL,
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(60) NOT NULL,
  resource_id VARCHAR(100),
  metadata_redacted JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON public.audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key VARCHAR(200) PRIMARY KEY,
  hit_count INTEGER NOT NULL DEFAULT 1,
  window_reset_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key VARCHAR(80) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Append-only immutability triggers
-- ============================================================================
DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_immutable BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) ON EVERY SINGLE TABLE
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hampers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hamper_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addon_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Public catalogue read-only
CREATE POLICY "catalog_collections_read" ON public.collections FOR SELECT USING (is_active OR public.is_admin());
CREATE POLICY "catalog_collections_admin" ON public.collections FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "catalog_hampers_read" ON public.hampers FOR SELECT USING (is_active OR public.is_admin());
CREATE POLICY "catalog_hampers_admin" ON public.hampers FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "catalog_products_read" ON public.products FOR SELECT USING (is_active OR public.is_admin());
CREATE POLICY "catalog_products_admin" ON public.products FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "catalog_hp_read" ON public.hamper_products FOR SELECT USING (true);
CREATE POLICY "catalog_hp_admin" ON public.hamper_products FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "catalog_addons_read" ON public.addons FOR SELECT USING (is_active OR public.is_admin());
CREATE POLICY "catalog_addons_admin" ON public.addons FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "catalog_addon_rules_read" ON public.addon_rules FOR SELECT USING (is_active OR public.is_admin());
CREATE POLICY "catalog_addon_rules_admin" ON public.addon_rules FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Profiles (users read/update own name/phone; cannot change role or status)
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE
  USING (auth.uid() = id AND public.current_user_status() = 'ACTIVE')
  WITH CHECK (
    auth.uid() = id
    AND role = public.current_user_role()
    AND status = public.current_user_status()
  );
CREATE POLICY "profiles_admin_manage" ON public.profiles FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Addresses, Cart, Wishlist (strict owner isolation)
CREATE POLICY "addresses_owner_all" ON public.addresses FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "cart_owner_all" ON public.cart_items FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "wishlist_owner_all" ON public.wishlists FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Orders (read own or staff/admin; direct client INSERT/UPDATE blocked — must use server RPC!)
CREATE POLICY "orders_select_owner_or_staff" ON public.orders FOR SELECT USING (auth.uid() = user_id OR public.is_staff_or_admin());
CREATE POLICY "order_items_select_owner_or_staff" ON public.order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_staff_or_admin()))
);
CREATE POLICY "order_history_select_owner_or_staff" ON public.order_status_history FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_staff_or_admin()))
);
CREATE POLICY "payments_select_owner_or_admin" ON public.payments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_admin()))
);

-- Inventory & stock movements (staff/admin read; mutations via RPC/admin)
CREATE POLICY "inventory_read_all" ON public.inventory FOR SELECT USING (true);
CREATE POLICY "inventory_admin_manage" ON public.inventory FOR UPDATE USING (public.is_staff_or_admin()) WITH CHECK (public.is_staff_or_admin());
CREATE POLICY "stock_movements_staff_read" ON public.stock_movements FOR SELECT USING (public.is_staff_or_admin());

-- Uploads (owner or admin)
CREATE POLICY "uploads_owner_select" ON public.uploads FOR SELECT USING (auth.uid() = owner_id OR public.is_admin());
CREATE POLICY "uploads_owner_insert" ON public.uploads FOR INSERT WITH CHECK (auth.uid() = owner_id);

-- Feedback (owner only may insert for their own order; owner/admin read)
CREATE POLICY "feedback_select_own_or_admin" ON public.feedback FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "feedback_insert_own_order" ON public.feedback FOR INSERT WITH CHECK (
  auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid())
);

-- Privacy consents & requests (owner + admin)
CREATE POLICY "consents_owner_select" ON public.consents FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "consents_owner_insert" ON public.consents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "data_requests_owner_select" ON public.data_requests FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "data_requests_owner_insert" ON public.data_requests FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "data_requests_admin_update" ON public.data_requests FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Audit logs (ADMIN read-only; no client insert/update/delete)
CREATE POLICY "audit_logs_admin_read" ON public.audit_logs FOR SELECT USING (public.is_admin());

-- rate_limits locked strictly to service role / SECURITY DEFINER RPCs
CREATE POLICY "rate_limits_deny_clients" ON public.rate_limits FOR ALL USING (false);

-- app_settings (public read for non-sensitive payment_qr metadata; admin write)
CREATE POLICY "app_settings_public_read" ON public.app_settings FOR SELECT USING (key = 'payment_qr' OR public.is_admin());
CREATE POLICY "app_settings_admin_write" ON public.app_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- Private Supabase Storage Bucket: zevora-uploads (5 MB, JPEG/PNG/WebP only!)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'zevora-uploads',
  'zevora-uploads',
  false, -- STRICTLY PRIVATE (served via short-lived signed URLs only)
  5242880, -- 5 MB hard limit
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Users may only upload/read inside their own `<auth.uid()>/...` folder
CREATE POLICY "storage_owner_insert" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'zevora-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "storage_owner_or_admin_select" ON storage.objects FOR SELECT
  USING (bucket_id = 'zevora-uploads' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin()));
CREATE POLICY "storage_owner_delete" ON storage.objects FOR DELETE
  USING (bucket_id = 'zevora-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);
