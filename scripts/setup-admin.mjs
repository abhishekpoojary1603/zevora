/**
 * Secure one-time admin account setup & verification script for Zevoraa (Supabase Auth).
 *
 * Usage (run in YOUR OWN terminal — NEVER commit or paste passwords/keys into chat):
 *   $env:SUPABASE_URL="https://qhhsxcdnfnoelvzraegr.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
 *   $env:SUPABASE_ANON_KEY="sb_publishable_Bym5Ntus20-aYgg1WWwQXg_jGhcdsKg" # optional, for sign-in verification
 *   $env:ADMIN_USER_ID="d22e7579-67f1-41e8-8a79-8f7b8658baa6"             # optional, updates existing user ONLY
 *   node scripts/setup-admin.mjs
 *
 * Security guarantees:
 * - Reads SUPABASE_SERVICE_ROLE_KEY only from environment variables (never files or frontend).
 * - Masked password input (never echoed, printed, or logged).
 * - Never creates a duplicate account when ADMIN_USER_ID or REQUIRE_EXISTING=true is set.
 * - Preserves existing profile name/phone and other users/admins untouched.
 * - Verifies email_confirmed_at, profile uniqueness, role='ADMIN', status='ACTIVE',
 *   and (if SUPABASE_ANON_KEY is provided) confirms live password sign-in works.
 */
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const targetUserId = (process.env.ADMIN_USER_ID || '').trim();
const requireExisting = Boolean(targetUserId) || process.env.REQUIRE_EXISTING === 'true';

if (!url || !serviceKey) {
  console.error('Error: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your terminal environment first.');
  process.exit(1);
}

function askText(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = Boolean(stdin.isRaw);
    let value = '';

    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.setEncoding('utf8');

    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        if (stdin.isTTY) stdin.setRawMode(wasRaw);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        if (stdin.isTTY) stdin.setRawMode(wasRaw);
        process.stdout.write('\n');
        process.exit(130);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };

    stdin.on('data', onData);
  });
}

async function main() {
  const emailInput = (process.env.ADMIN_EMAIL || (await askText('Admin Gmail address: '))).trim().toLowerCase();
  if (!emailInput.includes('@')) {
    throw new Error('Enter a valid email address.');
  }

  const password = process.env.ADMIN_PASSWORD || (await askHidden('Admin password (min 10 chars, input hidden): '));
  if (password.length < 10) {
    throw new Error('Password must be at least 10 characters long.');
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Locate existing Auth user safely (prefer exact user ID lookup)
  let existing = null;
  if (targetUserId) {
    const { data, error } = await admin.auth.admin.getUserById(targetUserId);
    if (error || !data?.user) {
      throw new Error(`Existing user ID ${targetUserId} not found. Aborting without creating any account.`);
    }
    if ((data.user.email || '').toLowerCase() !== emailInput) {
      throw new Error(`User ID ${targetUserId} does not match email ${emailInput}. Aborting for safety.`);
    }
    existing = data.user;
  } else {
    const { data: listData, error: listErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (listErr) throw listErr;
    existing = listData.users.find((u) => (u.email || '').toLowerCase() === emailInput) ?? null;
  }

  if (!existing && requireExisting) {
    throw new Error(`No existing Auth user found for ${emailInput}. Aborting without creating a duplicate account.`);
  }

  let userId;
  if (existing) {
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
    });
    if (error || !data?.user) throw error || new Error('Failed to update existing Auth user.');
    userId = data.user.id;
    console.log(`Updated existing Auth user (id: ${userId}) — email retained & confirmed.`);
  } else {
    const name = process.env.ADMIN_NAME || 'Zevora Admin';
    const { data, error } = await admin.auth.admin.createUser({
      email: emailInput,
      password,
      email_confirm: true,
      user_metadata: { name, adultConfirmed: true, accountNoticeAccepted: true, marketingConsent: false },
    });
    if (error || !data?.user) throw error || new Error('Failed to create admin user.');
    userId = data.user.id;
    console.log(`Created new Auth user (id: ${userId}).`);
  }

  // 2. Preserve existing profile fields (name, phone) and ensure role='ADMIN', status='ACTIVE'
  const { data: existingProfile, error: readProfErr } = await admin
    .from('profiles')
    .select('id, name, email, role, status, is_adult_confirmed')
    .eq('id', userId)
    .maybeSingle();
  if (readProfErr) throw readProfErr;

  if (existingProfile) {
    const { error: updProfErr } = await admin
      .from('profiles')
      .update({
        role: 'ADMIN',
        status: 'ACTIVE',
        is_adult_confirmed: true,
      })
      .eq('id', userId);
    if (updProfErr) throw updProfErr;
  } else {
    const { error: insProfErr } = await admin.from('profiles').insert({
      id: userId,
      name: process.env.ADMIN_NAME || 'Zevora Admin',
      email: emailInput,
      role: 'ADMIN',
      status: 'ACTIVE',
      is_adult_confirmed: true,
    });
    if (insProfErr) throw insProfErr;
  }

  // 3. Verify final Auth & Profile state
  const { data: verifiedAuth, error: verifyAuthErr } = await admin.auth.admin.getUserById(userId);
  if (verifyAuthErr || !verifiedAuth?.user) throw verifyAuthErr || new Error('Auth verification failed.');

  const { data: matchingProfiles, error: matchErr } = await admin
    .from('profiles')
    .select('id, email, role, status, is_adult_confirmed')
    .ilike('email', emailInput);
  if (matchErr) throw matchErr;

  const profileRow = matchingProfiles?.find((p) => p.id === userId);
  const emailConfirmed = Boolean(verifiedAuth.user.email_confirmed_at);

  console.log('\n--- Verification Summary ---');
  console.log('User ID:            ', verifiedAuth.user.id);
  console.log('Email:              ', verifiedAuth.user.email);
  console.log('email_confirmed_at: ', verifiedAuth.user.email_confirmed_at ?? 'NULL');
  console.log('Matching profiles:  ', matchingProfiles?.length ?? 0);
  console.log('Profile role:       ', profileRow?.role ?? 'MISSING');
  console.log('Profile status:     ', profileRow?.status ?? 'MISSING');

  if (!emailConfirmed || (matchingProfiles?.length ?? 0) !== 1 || profileRow?.role !== 'ADMIN' || profileRow?.status !== 'ACTIVE') {
    throw new Error('Post-update verification did not meet all checks.');
  }

  // 4. Optional live password login test (using public anon/publishable key only)
  if (anonKey) {
    const publicClient = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: signInData, error: signInErr } = await publicClient.auth.signInWithPassword({
      email: emailInput,
      password,
    });
    if (signInErr || !signInData?.user) {
      throw new Error(`Password login verification failed: ${signInErr?.message || 'unknown error'}`);
    }
    await publicClient.auth.signOut();
    console.log('Password sign-in:    VERIFIED (signed out cleanly)');
  } else {
    console.log('Password sign-in:    SKIPPED (set SUPABASE_ANON_KEY to verify sign-in automatically)');
  }

  console.log('\nDone! Your existing admin account is ready.');
  console.log('Next step: sign in at /admin/login and enrol TOTP 2FA at /admin/2fa.');
}

main().catch((err) => {
  console.error('Setup failed:', err.message || err);
  process.exit(1);
});
