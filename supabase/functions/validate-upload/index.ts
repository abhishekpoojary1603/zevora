// Supabase Edge Function: validate-upload
// Replaces ClamAV + AWS S3 pipeline with strict magic-byte check, 5 MB limit,
// no SVG, random UUID storage key inside private `zevora-uploads` bucket,
// and Postgres rate limiting (no Redis!).
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_PURPOSES = new Set(['RESIN_ART', 'PAYMENT_SCREENSHOT', 'FEEDBACK_PHOTO', 'QR_CONFIG']);

function detectMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  const head = new TextDecoder().decode(bytes.slice(0, 128)).toLowerCase();
  if (head.includes('<svg') || head.includes('<?xml')) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png';
  const ascii = new TextDecoder().decode(bytes.slice(0, 12));
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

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

  const adminClient = createClient(url, serviceKey);
  const { data: allowed } = await adminClient.rpc('check_rate_limit', {
    p_bucket_key: `upload:${user.id}`,
    p_max_hits: 20,
    p_window_seconds: 600,
  });
  if (!allowed) return Response.json({ error: 'Too many uploads. Try later.' }, { status: 429, headers: corsHeaders });

  const purpose = (new URL(req.url).searchParams.get('purpose') || '').toUpperCase();
  if (!ALLOWED_PURPOSES.has(purpose)) {
    return Response.json({ error: 'Invalid upload purpose' }, { status: 400, headers: corsHeaders });
  }
  if (purpose === 'QR_CONFIG') {
    const { data: prof } = await adminClient.from('profiles').select('role').eq('id', user.id).single();
    if (prof?.role !== 'ADMIN') return Response.json({ error: 'Admin required' }, { status: 403, headers: corsHeaders });
  }

  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length === 0 || raw.length > MAX_BYTES) {
    return Response.json({ error: 'File must be between 1 byte and 5 MB' }, { status: 400, headers: corsHeaders });
  }

  const mime = detectMime(raw);
  if (!mime) {
    return Response.json({ error: 'Only genuine JPEG, PNG, or WebP images allowed (no SVG)' }, { status: 400, headers: corsHeaders });
  }

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `${user.id}/${purpose.toLowerCase()}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await adminClient.storage
    .from('zevora-uploads')
    .upload(storagePath, raw, { contentType: mime, upsert: false });
  if (upErr) return Response.json({ error: 'Storage upload failed' }, { status: 500, headers: corsHeaders });

  const { data: record, error: dbErr } = await adminClient
    .from('uploads')
    .insert({ owner_id: user.id, purpose, storage_path: storagePath, mime_type: mime, size_bytes: raw.length })
    .select('id, purpose, mime_type, size_bytes, storage_path')
    .single();
  if (dbErr) return Response.json({ error: 'Database error' }, { status: 500, headers: corsHeaders });

  return Response.json(record, { status: 201, headers: corsHeaders });
});
