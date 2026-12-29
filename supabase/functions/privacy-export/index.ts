// Supabase Edge Function: privacy-export (India DPDP Act 2023)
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

  const admin = createClient(url, serviceKey);
  const { data: allowed } = await admin.rpc('check_rate_limit', {
    p_bucket_key: `export:${user.id}`,
    p_max_hits: 3,
    p_window_seconds: 3600,
  });
  if (!allowed) return Response.json({ error: 'Export rate limit reached' }, { status: 429, headers: corsHeaders });

  const [profile, addresses, orders, consents, feedback] = await Promise.all([
    userClient.from('profiles').select('id,name,email,phone,is_adult_confirmed,created_at').eq('id', user.id).single(),
    userClient.from('addresses').select('*').eq('user_id', user.id),
    userClient.from('orders').select('*, order_items(*)').eq('user_id', user.id),
    userClient.from('consents').select('*').eq('user_id', user.id),
    userClient.from('feedback').select('*').eq('user_id', user.id),
  ]);

  await admin.from('audit_logs').insert({
    actor_id: user.id,
    actor_role: 'CUSTOMER',
    action: 'privacy.data_exported',
    resource_type: 'user',
    resource_id: user.id,
  });

  return Response.json({
    exportedAt: new Date().toISOString(),
    profile: profile.data,
    addresses: addresses.data ?? [],
    orders: orders.data ?? [],
    consents: consents.data ?? [],
    feedback: feedback.data ?? [],
  }, { headers: corsHeaders });
});
