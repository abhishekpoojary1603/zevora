-- ============================================================================
-- Zevora Migration: Multi-item atomic order RPC, contact_messages table,
-- admin address SELECT policy, and admin helper RPCs (block user, adjust stock)
-- 100% additive — NO destructive statements.
-- ============================================================================

-- 1. Allow admins to view customer saved addresses (User Management modal)
CREATE POLICY "addresses_admin_select" ON public.addresses
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 2. Contact messages table (public submit, admin read-only)
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL CHECK (char_length(trim(name)) >= 2),
  email VARCHAR(254) NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject VARCHAR(160) NOT NULL CHECK (char_length(trim(subject)) >= 2),
  message VARCHAR(2000) NOT NULL CHECK (char_length(trim(message)) >= 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contact_messages_public_insert" ON public.contact_messages
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);
CREATE POLICY "contact_messages_admin_read" ON public.contact_messages
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 3. Multi-item atomic order creation (supports full cart OR single buy-now item)
CREATE OR REPLACE FUNCTION public.create_order_multi_atomic(
  p_idempotency_key TEXT,
  p_items JSONB,
  p_delivery JSONB,
  p_delivery_date DATE,
  p_hide_price BOOLEAN DEFAULT true
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_item JSONB;
  v_hamper_id UUID;
  v_qty INTEGER;
  v_hamper RECORD;
  v_addon_code_txt TEXT;
  v_code public.addon_code;
  v_seen_addons public.addon_code[];
  v_addon RECORD;
  v_item_base INTEGER;
  v_item_addons INTEGER;
  v_item_line_total INTEGER;
  v_addons_snapshot JSONB;
  v_subtotal_paise INTEGER := 0;
  v_delivery_fee_paise INTEGER;
  v_total_paise INTEGER;
  v_order_id UUID;
  v_order_number TEXT;
  v_stock_req RECORD;
  v_updated INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NULLIF(trim(COALESCE(p_idempotency_key, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Idempotency key is required';
  END IF;

  IF NOT public.check_rate_limit('order:' || v_uid::text, 10, 600) THEN
    RAISE EXCEPTION 'Too many order attempts. Please wait a few minutes.';
  END IF;

  SELECT id INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key AND user_id = v_uid;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one hamper';
  END IF;

  IF jsonb_array_length(p_items) > 20 THEN
    RAISE EXCEPTION 'Too many items in a single order';
  END IF;

  IF p_delivery_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN
    RAISE EXCEPTION 'Delivery date cannot be in the past';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_hamper_id := (v_item->>'hamperId')::uuid;
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    IF v_qty < 1 OR v_qty > 20 THEN
      RAISE EXCEPTION 'Quantity must be between 1 and 20';
    END IF;

    SELECT h.*, c.name AS collection_name, c.id AS col_id
      INTO v_hamper
      FROM public.hampers h
      JOIN public.collections c ON c.id = h.collection_id
      WHERE h.id = v_hamper_id AND h.is_active = true AND c.is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'One of the selected hampers is unavailable';
    END IF;

    v_item_base := v_hamper.price_paise;
    v_item_addons := 0;
    v_seen_addons := ARRAY[]::public.addon_code[];

    IF v_item ? 'addonCodes' AND jsonb_typeof(v_item->'addonCodes') = 'array' THEN
      FOR v_addon_code_txt IN SELECT jsonb_array_elements_text(v_item->'addonCodes') LOOP
        v_code := v_addon_code_txt::public.addon_code;
        IF v_code = ANY(v_seen_addons) THEN
          RAISE EXCEPTION 'Duplicate add-on % is not allowed', v_code;
        END IF;
        v_seen_addons := array_append(v_seen_addons, v_code);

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
        v_item_addons := v_item_addons + v_addon.price_paise;
      END LOOP;
    END IF;

    v_subtotal_paise := v_subtotal_paise + (v_item_base + v_item_addons) * v_qty;
  END LOOP;

  v_delivery_fee_paise := CASE WHEN v_subtotal_paise >= 120000 THEN 0 ELSE 7900 END;
  v_total_paise := v_subtotal_paise + v_delivery_fee_paise;

  FOR v_stock_req IN
    SELECT i.id AS inv_id, SUM((it.value->>'quantity')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) it
    JOIN public.hamper_products hp ON hp.hamper_id = (it.value->>'hamperId')::uuid
    JOIN public.inventory i ON i.product_id = hp.product_id
    GROUP BY i.id
    ORDER BY i.id
  LOOP
    UPDATE public.inventory
      SET reserved_qty = reserved_qty + v_stock_req.total_qty,
          version = version + 1,
          updated_at = NOW()
      WHERE id = v_stock_req.inv_id
        AND (on_hand_qty - reserved_qty) >= v_stock_req.total_qty;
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

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_hamper_id := (v_item->>'hamperId')::uuid;
    v_qty := (v_item->>'quantity')::integer;

    SELECT h.*, c.name AS collection_name, c.id AS col_id, c.slug AS collection_slug, c.image_path AS collection_image
      INTO v_hamper
      FROM public.hampers h
      JOIN public.collections c ON c.id = h.collection_id
      WHERE h.id = v_hamper_id;

    v_item_base := v_hamper.price_paise;
    v_item_addons := 0;
    v_addons_snapshot := '[]'::jsonb;

    IF v_item ? 'addonCodes' AND jsonb_typeof(v_item->'addonCodes') = 'array' THEN
      FOR v_addon_code_txt IN SELECT jsonb_array_elements_text(v_item->'addonCodes') LOOP
        v_code := v_addon_code_txt::public.addon_code;
        SELECT a.* INTO v_addon FROM public.addons a WHERE a.code = v_code;
        v_item_addons := v_item_addons + v_addon.price_paise;
        v_addons_snapshot := v_addons_snapshot || jsonb_build_object(
          'code', v_addon.code,
          'name', v_addon.name,
          'pricePaise', v_addon.price_paise,
          'summary', COALESCE(v_item->'addonSummaries'->>v_addon_code_txt, v_addon.tagline)
        );
      END LOOP;
    END IF;

    v_item_line_total := (v_item_base + v_item_addons) * v_qty;

    INSERT INTO public.order_items (
      order_id, hamper_id, collection_name, hamper_name, tier,
      quantity, unit_base_paise, unit_addons_paise, line_total_paise,
      customisation_snapshot, addons_snapshot
    ) VALUES (
      v_order_id, v_hamper.id, v_hamper.collection_name,
      v_hamper.collection_name || ' — ' || v_hamper.name, v_hamper.tier::text,
      v_qty, v_item_base, v_item_addons, v_item_line_total,
      COALESCE(v_item->'customisation', '{}'::jsonb), v_addons_snapshot
    );
  END LOOP;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, actor_id, note)
  VALUES (v_order_id, NULL, 'PENDING_PAYMENT', v_uid, 'Order created and stock reserved.');

  FOR v_stock_req IN
    SELECT i.id AS inv_id, SUM((it.value->>'quantity')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) it
    JOIN public.hamper_products hp ON hp.hamper_id = (it.value->>'hamperId')::uuid
    JOIN public.inventory i ON i.product_id = hp.product_id
    GROUP BY i.id
    ORDER BY i.id
  LOOP
    INSERT INTO public.stock_movements (inventory_id, order_id, actor_id, type, delta, reason)
    VALUES (v_stock_req.inv_id, v_order_id, v_uid, 'RESERVE', -v_stock_req.total_qty, 'Reserved for ' || v_order_number);
  END LOOP;

  RETURN v_order_id;
END;
$$;

-- 4. Admin block/unblock user safely + audit log
CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_user_id UUID,
  p_status public.user_status
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_target RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  IF p_status NOT IN ('ACTIVE', 'BLOCKED') THEN
    RAISE EXCEPTION 'Status must be ACTIVE or BLOCKED';
  END IF;
  IF p_user_id = v_uid THEN
    RAISE EXCEPTION 'You cannot change your own account status';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v_target.role = 'ADMIN' THEN
    RAISE EXCEPTION 'Admin accounts cannot be blocked';
  END IF;

  UPDATE public.profiles SET status = p_status, updated_at = NOW() WHERE id = p_user_id;
  INSERT INTO public.audit_logs (actor_id, actor_role, action, resource_type, resource_id, metadata_redacted)
  VALUES (v_uid, 'ADMIN', 'user.status_updated', 'profile', p_user_id::text, jsonb_build_object('from', v_target.status, 'to', p_status));
END;
$$;

-- 5. Staff/Admin inventory adjustment + stock_movements + audit_logs
CREATE OR REPLACE FUNCTION public.admin_adjust_stock(
  p_product_id UUID,
  p_new_on_hand INTEGER,
  p_reason TEXT DEFAULT 'Manual inventory adjustment'
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role public.user_role := public.current_user_role();
  v_inv RECORD;
  v_delta INTEGER;
BEGIN
  IF NOT public.is_staff_or_admin() THEN
    RAISE EXCEPTION 'Staff or admin permission required';
  END IF;
  IF p_new_on_hand < 0 THEN
    RAISE EXCEPTION 'Stock cannot be negative';
  END IF;

  SELECT * INTO v_inv FROM public.inventory WHERE product_id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory record not found'; END IF;
  IF p_new_on_hand < v_inv.reserved_qty THEN
    RAISE EXCEPTION 'Stock cannot be less than currently reserved quantity (%)', v_inv.reserved_qty;
  END IF;

  v_delta := p_new_on_hand - v_inv.on_hand_qty;
  UPDATE public.inventory
    SET on_hand_qty = p_new_on_hand,
        version = version + 1,
        updated_at = NOW()
    WHERE id = v_inv.id;

  IF v_delta <> 0 THEN
    INSERT INTO public.stock_movements (inventory_id, actor_id, type, delta, reason)
    VALUES (
      v_inv.id, v_uid,
      CASE WHEN v_delta > 0 THEN 'RESTOCK'::public.stock_movement_type ELSE 'ADJUST'::public.stock_movement_type END,
      v_delta, left(COALESCE(NULLIF(trim(p_reason), ''), 'Manual adjustment'), 190)
    );
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, resource_type, resource_id, metadata_redacted)
  VALUES (v_uid, v_role::text, 'inventory.adjusted', 'product', p_product_id::text, jsonb_build_object('delta', v_delta, 'newOnHand', p_new_on_hand));
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_multi_atomic(TEXT, JSONB, JSONB, DATE, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order_multi_atomic(TEXT, JSONB, JSONB, DATE, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_set_user_status(UUID, public.user_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_status(UUID, public.user_status) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_adjust_stock(UUID, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_stock(UUID, INTEGER, TEXT) TO authenticated;
