-- Allow Supabase Realtime (RLS-enforced) to broadcast new orders and payment updates
-- so the Admin Dashboard updates automatically when customers order from another device.
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders, public.payments;
