-- ============================================================================
-- Zevora Server-Side PostgreSQL RPC Functions (SECURITY DEFINER)
-- Replaces NestJS + Redis for:
--   1. Postgres-based rate limiting (no Redis needed)
--   2. Server-side order pricing + atomic last-item stock reservation + idempotency
--   3. Static UPI QR submission with global unique UTR hash
--   4. Pre-crafting cancellation with atomic stock release
--   5. Admin payment approve/reject + order status state machine + audit logging
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key TEXT,
  p_max_hits INTEGER,
  p_window_seconds INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_count INTEGER;
BEGIN
  INSERT INTO public.rate_limits (bucket_key, hit_count, window_reset_at)
  VALUES (p_bucket_key, 1, v_now + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket_key) DO UPDATE SET
    hit_count = CASE
      WHEN rate_limits.window_reset_at <= v_now THEN 1
      ELSE rate_limits.hit_count + 1
    END,
    window_reset_at = CASE
      WHEN rate_limits.window_reset_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE rate_limits.window_reset_at
    END
  RETURNING hit_count INTO v_count;

  RETURN v_count <= p_max_hits;
END;
$$;

-- Server-side order creation: ignores ANY client price/total!
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_idempotency_key TEXT,
  p_hamper_id UUID,
  p_quantity INTEGER,
  p_customisation JSONB,
  p_addon_codes public.addon_code[],
  p_delivery JSONB,
  p_delivery_date DATE,
  p_hide_price BOOLEAN DEFAULT true
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_hamper RECORD;
  v_base_paise INTEGER;
  v_addons_paise INTEGER := 0;
  v_subtotal_paise INTEGER;
  v_delivery_fee_paise INTEGER;
  v_total_paise INTEGER;
  v_order_id UUID;
  v_order_number TEXT;
  v_code public.addon_code;
  v_addon RECORD;
  v_addons_snapshot JSONB := '[]'::jsonb;
  v_prod RECORD;
  v_updated INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.check_rate_limit('order:' || v_uid::text, 10, 600) THEN
    RAISE EXCEPTION 'Too many order attempts. Please wait a few minutes.';
  END IF;

  -- Idempotency: return existing order cleanly on double click
  SELECT id INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key AND user_id = v_uid;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  IF p_quantity < 1 OR p_quantity > 20 THEN
    RAISE EXCEPTION 'Quantity must be between 1 and 20';
  END IF;

  IF p_delivery_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN
    RAISE EXCEPTION 'Delivery date cannot be in the past';
  END IF;

  SELECT h.*, c.name AS collection_name, c.id AS col_id
    INTO v_hamper
    FROM public.hampers h
    JOIN public.collections c ON c.id = h.collection_id
    WHERE h.id = p_hamper_id AND h.is_active = true AND c.is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected hamper is unavailable';
  END IF;

  v_base_paise := v_hamper.price_paise;

  -- Validate add-on eligibility & compute exact paise from DB
  IF p_addon_codes IS NOT NULL THEN
    FOREACH v_code IN ARRAY p_addon_codes LOOP
      SELECT a.* INTO v_addon
        FROM public.addons a
        JOIN public.addon_rules r ON r.addon_id = a.id
        WHERE a.code = v_code
          AND r.collection_id = v_hamper.col_id
          AND a.is_active = true
          AND r.is_active = true;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Add-on % is not eligible for collection %', v_code, v_hamper.collection_name;
      END IF;
      v_addons_paise := v_addons_paise + v_addon.price_paise;
      v_addons_snapshot := v_addons_snapshot || jsonb_build_object(
        'code', v_addon.code,
        'name', v_addon.name,
        'pricePaise', v_addon.price_paise
      );
    END LOOP;
  END IF;

  v_subtotal_paise := (v_base_paise + v_addons_paise) * p_quantity;
  v_delivery_fee_paise := CASE WHEN v_subtotal_paise >= 120000 THEN 0 ELSE 7900 END;
  v_total_paise := v_subtotal_paise + v_delivery_fee_paise;

  -- Atomically reserve stock for every product inside the hamper (prevents last-item race!)
  FOR v_prod IN
    SELECT hp.product_id, i.id AS inv_id
    FROM public.hamper_products hp
    JOIN public.inventory i ON i.product_id = hp.product_id
    WHERE hp.hamper_id = v_hamper.id
  LOOP
    UPDATE public.inventory
      SET reserved_qty = reserved_qty + p_quantity,
          version = version + 1,
          updated_at = NOW()
      WHERE id = v_prod.inv_id
        AND (on_hand_qty - reserved_qty) >= p_quantity;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RAISE EXCEPTION 'One or more keepsake items just ran out of stock';
    END IF;
  END LOOP;

  v_order_number := 'ZEV-' || TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY') || '-' || LPAD((FLOOR(RANDOM() * 899999) + 100000)::text, 6, '0');

  INSERT INTO public.orders (
    order_number, user_id, idempotency_key, status,
    subtotal_paise, delivery_fee_paise, total_paise,
    delivery_snapshot, delivery_city, delivery_state, delivery_pin_code,
    delivery_date, hide_price_from_recipient
  ) VALUES (
    v_order_number, v_uid, p_idempotency_key, 'PENDING_PAYMENT',
    v_subtotal_paise, v_delivery_fee_paise, v_total_paise,
    p_delivery,
    COALESCE(p_delivery->>'city', ''),
    COALESCE(p_delivery->>'state', ''),
    COALESCE(p_delivery->>'pinCode', ''),
    p_delivery_date,
    COALESCE(p_hide_price, true)
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (
    order_id, hamper_id, collection_name, hamper_name, tier,
    quantity, unit_base_paise, unit_addons_paise, line_total_paise,
    customisation_snapshot, addons_snapshot
  ) VALUES (
    v_order_id, v_hamper.id, v_hamper.collection_name,
    v_hamper.collection_name || ' — ' || v_hamper.name, v_hamper.tier::text,
    p_quantity, v_base_paise, v_addons_paise, v_subtotal_paise,
    COALESCE(p_customisation, '{}'::jsonb), v_addons_snapshot
  );

  INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
  VALUES (v_order_id, NULL, 'PENDING_PAYMENT', v_uid, 'Order created and stock reserved.');

  -- Write append-only stock movement entries
  FOR v_prod IN
    SELECT i.id AS inv_id
    FROM public.hamper_products hp
    JOIN public.inventory i ON i.product_id = hp.product_id
    WHERE hp.hamper_id = v_hamper.id
  LOOP
    INSERT INTO public.stock_movements (inventory_id, order_id, actor_id, type, delta, reason)
    VALUES (v_prod.inv_id, v_order_id, v_uid, 'RESERVE', -p_quantity, 'Reserved for ' || v_order_number);
  END LOOP;

  RETURN v_order_id;
END;
$$;

-- Submit static UPI UTR (never auto-marks paid; blocks reused UTRs!)
CREATE OR REPLACE FUNCTION public.submit_payment_proof(
  p_order_id UUID,
  p_idempotency_key TEXT,
  p_utr TEXT,
  p_screenshot_upload_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order RECORD;
  v_clean_utr TEXT := UPPER(trim(p_utr));
  v_utr_hash TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT public.check_rate_limit('pay:' || v_uid::text, 10, 600) THEN
    RAISE EXCEPTION 'Too many payment attempts. Please wait a few minutes.';
  END IF;
  IF v_clean_utr !~ '^[A-Z0-9]{8,22}$' THEN
    RAISE EXCEPTION 'Enter a valid UPI Transaction ID (8-22 letters/digits)';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.status NOT IN ('PENDING_PAYMENT', 'PAYMENT_REJECTED') THEN
    RAISE EXCEPTION 'Payment cannot be submitted for status %', v_order.status;
  END IF;

  v_utr_hash := encode(digest(v_clean_utr, 'sha256'), 'hex');
  IF EXISTS (SELECT 1 FROM public.payments WHERE utr_hash = v_utr_hash) THEN
    RAISE EXCEPTION 'This UTR has already been used. Please check your bank statement.';
  END IF;

  INSERT INTO public.payments (
    order_id, idempotency_key, amount_paise, provider,
    utr_hash, utr_last4, screenshot_upload_id, status
  ) VALUES (
    v_order.id, p_idempotency_key, v_order.total_paise, 'STATIC_UPI_QR',
    v_utr_hash, right(v_clean_utr, 4), p_screenshot_upload_id, 'PENDING'
  ) ON CONFLICT (idempotency_key) DO NOTHING;

  UPDATE public.orders SET status = 'VERIFICATION_PENDING', updated_at = NOW() WHERE id = v_order.id;
  INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
  VALUES (v_order.id, v_order.status, 'VERIFICATION_PENDING', v_uid, 'UTR submitted (ending ' || right(v_clean_utr, 4) || ')');

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'status', 'VERIFICATION_PENDING',
    'label', 'Placed, payment verification pending'
  );
END;
$$;

-- Cancel allowed ONLY before BEING_CRAFTED (releases reserved stock)
CREATE OR REPLACE FUNCTION public.cancel_order_atomic(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'Cancelled before crafting'
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order RECORD;
  v_mv RECORD;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND (user_id = v_uid OR public.is_admin());
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.status NOT IN ('PENDING_PAYMENT', 'VERIFICATION_PENDING', 'PAYMENT_REJECTED', 'PAYMENT_VERIFIED') THEN
    RAISE EXCEPTION 'Orders cannot be cancelled once crafting has begun';
  END IF;

  UPDATE public.orders SET status = 'CANCELLED', updated_at = NOW() WHERE id = v_order.id;
  INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
  VALUES (v_order.id, v_order.status, 'CANCELLED', v_uid, left(COALESCE(p_reason, ''), 280));

  FOR v_mv IN
    SELECT inventory_id, ABS(delta) AS qty
    FROM public.stock_movements
    WHERE order_id = v_order.id AND type = 'RESERVE'
  LOOP
    UPDATE public.inventory
      SET reserved_qty = GREATEST(0, reserved_qty - v_mv.qty),
          version = version + 1,
          updated_at = NOW()
      WHERE id = v_mv.inventory_id;
    INSERT INTO public.stock_movements (inventory_id, order_id, actor_id, type, delta, reason)
    VALUES (v_mv.inventory_id, v_order.id, v_uid, 'RELEASE', v_mv.qty, 'Released on cancel of ' || v_order.order_number);
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, resource_type, resource_id)
  VALUES (v_uid, public.current_user_role()::text, 'order.cancelled', 'order', v_order.id::text);
END;
$$;

-- Admin-only payment verification (requires bank check confirmation flag!)
CREATE OR REPLACE FUNCTION public.admin_review_payment(
  p_order_id UUID,
  p_approve BOOLEAN,
  p_bank_checked BOOLEAN DEFAULT false,
  p_reason TEXT DEFAULT ''
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order RECORD;
  v_payment RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  IF p_approve AND NOT p_bank_checked THEN
    RAISE EXCEPTION 'You must confirm the credit directly inside your bank account';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.status <> 'VERIFICATION_PENDING' THEN
    RAISE EXCEPTION 'Order is not awaiting payment verification';
  END IF;
  SELECT * INTO v_payment FROM public.payments WHERE order_id = p_order_id AND status = 'PENDING' ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'No pending payment found'; END IF;

  IF p_approve THEN
    UPDATE public.payments SET status = 'VERIFIED', reviewed_by_id = v_uid, reviewed_at = NOW(), review_reason = 'Confirmed against bank statement' WHERE id = v_payment.id;
    UPDATE public.orders SET status = 'PAYMENT_VERIFIED', updated_at = NOW() WHERE id = v_order.id;
    INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
    VALUES (v_order.id, v_order.status, 'PAYMENT_VERIFIED', v_uid, 'Admin verified bank credit');
    INSERT INTO public.audit_logs (actor_id, actor_role, action, resource_type, resource_id, metadata_redacted)
    VALUES (v_uid, 'ADMIN', 'payment.approved', 'payment', v_payment.id::text, jsonb_build_object('orderId', v_order.id, 'utrLast4', v_payment.utr_last4));
  ELSE
    UPDATE public.payments SET status = 'REJECTED', reviewed_by_id = v_uid, reviewed_at = NOW(), review_reason = COALESCE(NULLIF(trim(p_reason), ''), 'UTR could not be matched') WHERE id = v_payment.id;
    UPDATE public.orders SET status = 'PAYMENT_REJECTED', updated_at = NOW() WHERE id = v_order.id;
    INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
    VALUES (v_order.id, v_order.status, 'PAYMENT_REJECTED', v_uid, COALESCE(NULLIF(trim(p_reason), ''), 'UTR could not be matched'));
    INSERT INTO public.audit_logs (actor_id, actor_role, action, resource_type, resource_id, metadata_redacted)
    VALUES (v_uid, 'ADMIN', 'payment.rejected', 'payment', v_payment.id::text, jsonb_build_object('orderId', v_order.id));
  END IF;
END;
$$;
