-- Least-privilege Data API grants (RLS enforces row-level ownership & admin checks)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Public catalogue: anon SELECT only
GRANT SELECT ON TABLE
  public.collections,
  public.hampers,
  public.products,
  public.hamper_products,
  public.addons,
  public.addon_rules,
  public.inventory,
  public.app_settings
TO anon;

-- Contact form: anon INSERT only
GRANT INSERT ON TABLE public.contact_messages TO anon;

-- Authenticated catalogue & settings (mutations strictly gated by is_admin() RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.collections,
  public.hampers,
  public.products,
  public.hamper_products,
  public.addons,
  public.addon_rules,
  public.app_settings
TO authenticated;

-- Authenticated inventory (mutations gated by is_staff_or_admin() RLS + admin_adjust_stock RPC)
GRANT SELECT, INSERT, UPDATE ON TABLE public.inventory TO authenticated;

-- Profiles (NO client INSERT or DELETE; role/status guarded by RLS + RPC)
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

-- Strict owner-isolated CRUD tables
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.addresses,
  public.cart_items,
  public.wishlists
TO authenticated;

-- Read-only to authenticated clients (ALL writes go strictly through SECURITY DEFINER RPCs)
GRANT SELECT ON TABLE
  public.orders,
  public.order_items,
  public.order_status_history,
  public.payments,
  public.stock_movements,
  public.audit_logs
TO authenticated;

-- Owner-scoped inserts + reads
GRANT SELECT, INSERT ON TABLE
  public.uploads,
  public.consents,
  public.feedback,
  public.contact_messages
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.data_requests TO authenticated;

-- Allow admins to initialize inventory rows when creating new products
CREATE POLICY "inventory_admin_insert" ON public.inventory
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
