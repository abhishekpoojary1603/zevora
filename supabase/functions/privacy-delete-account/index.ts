// Supabase Edge Function: privacy-delete-account (India DPDP Act 2023)
// Erases personal profile/addresses/cart/wishlist and anonymises historical orders
// while preserving legally required financial totals & append-only audit logs.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });

  const body = await req.json().catch(() => ({})) as { acknowledgeRetention?: boolean };
  if (!body.acknowledgeRetention) {
    return Response.json({ error: 'Retention acknowledgement required' }, { status: 400, headers: corsHeaders });
  }

  const admin = createClient(url, serviceKey);
  await Promise.all([
    admin.from('addresses').delete().eq('user_id', user.id),
    admin.from('cart_items').delete().eq('user_id', user.id),
    admin.from('wishlists').delete().eq('user_id', user.id),
    admin.from('orders').update({ delivery_snapshot: { deleted: true } }).eq('user_id', user.id),
    admin.from('profiles').update({
      name: 'Deleted User',
      email: `deleted-${user.id}@anonymised.invalid`,
      phone: '',
      status: 'DELETED',
      deleted_at: new Date().toISOString(),
    }).eq('id', user.id),
  ]);

  await admin.from('audit_logs').insert({
    actor_id: user.id,
    actor_role: 'CUSTOMER',
    action: 'privacy.account_deleted_anonymised',
    resource_type: 'user',
    resource_id: user.id,
  });

  await admin.auth.admin.signOut(user.id).catch(() => undefined);
  return Response.json({ message: 'Personal data erased or anonymised.' }, { headers: corsHeaders });
});
