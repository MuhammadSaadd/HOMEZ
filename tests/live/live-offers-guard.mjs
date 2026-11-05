// Genuine-offer API guards (local only). Never applies an offer: only refused/preview paths are exercised.
//   BASE=http://localhost:3144 npx tsx --env-file=.env.local tests/live/live-offers-guard.mjs
import { createClient } from '@supabase/supabase-js';
import * as adminAuth from '../../src/lib/adminAuth.ts';

const getAdminSessionToken = adminAuth.getAdminSessionToken ?? adminAuth.default.getAdminSessionToken;
const BASE = process.env.BASE || '';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('Local BASE only'); process.exit(2); }
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const cookieFor = (id) => `imzone_admin_session=${getAdminSessionToken(id, 900)}`;
const csrf = async (cookie) => (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { cookie } })).json()).token;
const call = async (cookie, method, body) => {
  const headers = { cookie: cookie ?? '', 'content-type': 'application/json' };
  if (cookie && method !== 'GET') headers['x-imzone-csrf'] = await csrf(cookie);
  const r = await fetch(`${BASE}/api/admin/offers`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const { data: staff } = await sb.from('staff_profiles').select('user_id,role').eq('is_active', true);
const owner = staff.find((s) => s.role === 'owner'), mod = staff.find((s) => s.role !== 'owner');
const { data: target } = await sb.from('products').select('id,sku,price,old_price_egp').eq('sku', 'BRAUN-SE3000').single();

ok((await call(null, 'GET')).status === 401, 'anonymous GET refused');
if (mod) ok((await call(cookieFor(mod.user_id), 'POST', { action: 'preview', items: [] })).status === 403, 'moderator refused');
const oc = cookieFor(owner.user_id);
const g = await call(oc, 'GET');
ok(g.status === 200 && Array.isArray(g.json.products) && g.json.products.every((p) => Number(p.price) > 0), 'owner GET lists priced products');
const higher = await call(oc, 'POST', { action: 'preview', items: [{ id: target.id, sale_price: Number(target.price) + 250 }] });
ok(higher.status === 200 && higher.json.preview[0].problems.some((x) => /lower/.test(x)), 'sale price above current price flagged');
const fine = await call(oc, 'POST', { action: 'preview', items: [{ id: target.id, sale_price: Number(target.price) - 200 }] });
ok(fine.status === 200 && fine.json.preview[0].previous_price === Number(target.price) && fine.json.preview[0].saving === 200 && !fine.json.preview[0].problems.length, 'preview uses the current price as the previous price');
ok((await call(oc, 'POST', { action: 'apply', items: [{ id: target.id, sale_price: Number(target.price) - 200 }], reason: 'test' })).status === 400, 'apply without confirmation refused');
ok((await call(oc, 'POST', { action: 'apply', items: [{ id: target.id, sale_price: Number(target.price) - 200 }], confirm: true })).status === 400, 'apply without a reason refused');
ok((await call(oc, 'POST', { action: 'apply', items: [{ id: target.id, sale_price: Number(target.price) + 1 }], confirm: true, reason: 'should fail' })).status === 400, 'apply with a non-reduction refused');
const { data: after } = await sb.from('products').select('price,old_price_egp').eq('id', target.id).single();
ok(Number(after.price) === Number(target.price) && after.old_price_egp === target.old_price_egp, 'product price unchanged by the guard tests');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
