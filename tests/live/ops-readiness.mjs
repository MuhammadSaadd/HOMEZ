// Read-only operational readiness check. Never creates accounts, orders or changes grants.
// Usage: node --env-file=.env.local tests/live/ops-readiness.mjs
// Optional: BASE=https://preview-url node --env-file=.env.local tests/live/ops-readiness.mjs
import { createClient } from '@supabase/supabase-js';

const EXPECTED_SUPABASE = 'bvpwbvjgleelcodgaeeb';
const BASE = (process.env.BASE || 'https://imzoneonline.com').replace(/\/$/, '');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const service = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
let failures = 0;
const result = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'BLOCKED'} ${label}`);
  if (!ok) failures++;
};

if (!url || !service || !url.startsWith(`https://${EXPECTED_SUPABASE}.supabase.co`)) {
  console.error('BLOCKED: configure the NEW homeX Supabase project in the local environment before testing.');
  process.exit(2);
}

const db = createClient(url, service, { auth: { persistSession: false } });
try {
  const { data: staff, error } = await db
    .from('staff_profiles')
    .select('user_id,role,username,is_active')
    .eq('is_active', true);
  if (error) throw new Error('Unable to read staff profiles.');
  const owners = (staff || []).filter((s) => s.role === 'owner');
  const moderators = (staff || []).filter((s) => s.role === 'employee');
  result(owners.length === 1 && owners[0].username === 'admin123', 'Exactly one active Owner (admin123)');
  result(moderators.length === 1 && moderators[0].username === 'moderator123', 'Exactly one active Moderator (moderator123)');
  result((staff || []).length === 2, 'Exactly two active staff identities');

  for (const [kind, account] of [['Owner', owners[0]], ['Moderator', moderators[0]]]) {
    if (!account) continue;
    const { data, error: authError } = await db.auth.admin.getUserById(account.user_id);
    result(!authError && !!data?.user && !data.user.banned_until, `${kind} has an available Supabase Auth identity`);
  }
  if (moderators[0]) {
    const { data: caps, error: capError } = await db
      .from('staff_permissions').select('capability').eq('user_id', moderators[0].user_id);
    const actual = new Set((caps || []).map((r) => r.capability));
    const expected = ['catalog.read', 'orders.read', 'customer_pii.read', 'inventory.adjust'];
    result(!capError && actual.size === expected.length && expected.every((cap) => actual.has(cap)),
      'Moderator has read/stock permissions only');
  }
} catch (e) {
  result(false, 'Staff database checks unavailable; verify environment, roles and RLS');
}

async function probe(path, opts = {}) {
  const response = await fetch(BASE + path, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...opts });
  return response.status;
}
try {
  const home = await probe('/');
  result(home === 200, 'Storefront responds successfully');
} catch { result(false, 'Storefront HTTP check failed'); }
try {
  const admin = await probe('/api/admin-session');
  result(admin === 401, 'Unauthenticated admin session rejected');
} catch { result(false, 'Admin session HTTP check failed'); }
try {
  // No order items: this request cannot create a valid order and makes no database change.
  const checkout = await probe('/api/store/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  result([400, 503].includes(checkout), 'Checkout rejects an empty order');
  console.log(`INFO Checkout response: HTTP ${checkout} (${checkout === 503 ? 'ordering disabled' : 'API guard reached; ordering status needs independent verification'})`);
} catch { result(false, 'Checkout HTTP check failed'); }

console.log(`\n${failures ? 'NO-GO' : 'READ-ONLY PREFLIGHT PASSED'}: ${failures} failure(s).`);
console.log('No roles were created and no production flags or database permissions were modified.');
console.log('This check does not replace authenticated role, live COD/order, or stock-restoration tests.');
process.exitCode = failures ? 1 : 0;
