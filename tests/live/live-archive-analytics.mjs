// Local-only checks for order archive permissions and the analytics endpoint. Never modifies a real order:
// the owner archive call targets a random (non-existent) order ID; archive semantics are covered by tests/db.
//   BASE=http://localhost:3131 npx tsx --env-file=.env.local tests/live/live-archive-analytics.mjs
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import * as adminAuth from '../../src/lib/adminAuth';
const getAdminSessionToken = adminAuth.getAdminSessionToken ?? adminAuth.default.getAdminSessionToken;

if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(process.env.BASE || 'http://localhost')) throw new Error('local only');
const BASE = process.env.BASE || 'http://localhost:3131';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const staffOf = async (role) => (await sb.from('staff_profiles').select('user_id').eq('role', role).eq('is_active', true).single()).data?.user_id;
const cookieFor = (id) => `imzone_admin_session=${getAdminSessionToken(id, 900)}`;
const csrf = async (cookie) => (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { cookie } })).json()).token;
const call = async (cookie, method, path, body) => {
  const h = { cookie, 'user-agent': 'Mozilla/5.0 Chrome/130' };
  if (method !== 'GET' && cookie) h['x-imzone-csrf'] = await csrf(cookie);
  if (body !== undefined) h['content-type'] = 'application/json';
  const r = await fetch(`${BASE}${path}`, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch { /* */ }
  return { status: r.status, json };
};

const owner = await staffOf('owner');
const mod = await staffOf('employee');
const o = cookieFor(owner);
const before = (await sb.from('orders').select('id,status,total,archived_at').order('created_at')).data;

ok((await call('', 'POST', `/api/admin/orders/${randomUUID()}`, { archived: true })).status === 401, 'anonymous archive rejected (401)');
ok((await call(o, 'POST', `/api/admin/orders/${randomUUID()}`, { archived: true })).status === 404, 'owner archive reaches DB (unknown order -> 404)');
ok((await call(o, 'POST', `/api/admin/orders/${randomUUID()}`, { archived: 'yes' })).status === 400, 'owner archive validates body');
if (mod) {
  const m = cookieFor(mod);
  ok((await call(m, 'POST', `/api/admin/orders/${randomUUID()}`, { archived: true })).status === 403, 'moderator archive forbidden (403)');
  const ma = await call(m, 'GET', '/api/admin/analytics?range=7d');
  const caps = (await sb.from('staff_permissions').select('capability').eq('user_id', mod)).data?.map((r) => r.capability) ?? [];
  ok(caps.includes('orders.read') ? ma.status === 200 : ma.status === 403, `moderator analytics follows orders.read (${ma.status})`);
} else console.log('SKIP no active moderator');
ok((await call('', 'GET', '/api/admin/analytics?range=7d')).status === 401, 'anonymous analytics rejected');
for (const range of ['today', '7d', '30d']) {
  const r = await call(o, 'GET', `/api/admin/analytics?range=${range}`);
  ok(r.status === 200 && r.json?.ok && Array.isArray(r.json.orders?.daily) && r.json.orders.daily.length === { today: 1, '7d': 7, '30d': 30 }[range], `analytics ${range}: ${r.json?.orders?.orders} orders, ga4 connected=${r.json?.ga4?.connected} ${JSON.stringify(r.json?.ga4?.missing ?? r.json?.ga4?.error ?? '')}`);
}
ok((await call(o, 'GET', '/api/admin/analytics?range=1y')).status === 400, 'bad range rejected');
const after = (await sb.from('orders').select('id,status,total,archived_at').order('created_at')).data;
ok(JSON.stringify(before) === JSON.stringify(after), 'live orders unchanged by tests');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
