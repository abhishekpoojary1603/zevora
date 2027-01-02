-- ============================================================================
-- Zevora Migration: Guest Checkout, Sequential Order IDs (ZEV-YYYY-00001),
-- and Secure Token-Based Order Tracking (SHA-256 hashed 256-bit token).
-- 100% additive — preserves all existing customer accounts and orders.
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START WITH 1 INCREMENT BY 1 NO CYCLE;

CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN 'ZEV-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' || LPAD(nextval('public.order_number_seq')::text, 5, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.generate_order_number() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.orders ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS guest_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS guest_phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS tracking_token_hash VARCHAR(128) UNIQUE;

DO $$ BEGIN
  ALTER TABLE public.orders
    ADD CONSTRAINT orders_owner_or_guest_chk CHECK (
      (is_guest = true AND user_id IS NULL AND guest_name IS NOT NULL AND guest_phone IS NOT NULL)
      OR (is_guest = false AND user_id IS NOT NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS orders_tracking_hash_idx ON public.orders (tracking_token_hash) WHERE tracking_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_is_guest_idx ON public.orders (is_guest, created_at DESC);

-- Full RPC definitions mirrored in live migration `guest_checkout_and_sequential_order_ids`:
-- 1. create_order_multi_atomic (uses generate_order_number + tracking_token_hash)
-- 2. create_guest_order_with_payment (atomic guest order + stock reserve + UTR proof + tracking token)
-- 3. track_order_by_token (rate-limited SHA-256 token verification; masked phone/address)
-- 4. resubmit_guest_payment_proof (valid token required)
-- 5. cancel_guest_order_by_token (valid token required, releases reserved stock)
