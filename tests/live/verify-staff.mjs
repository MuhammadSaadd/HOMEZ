// Verifies the REAL staff accounts against a deployment. Passwords come from a JSON file (STAFF_FILE, outside the repo); never printed.
//   STAFF_FILE=<path> BASE=https://imzoneonline.com node --env-file=.env.local tests/live/verify-staff.mjs
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE;
if (!BASE) { console.error('Set BASE (a local production server, e.g. http://localhost:3101). Production login shares the client IP limiter (5/15 min) and would lock out the owner; to override set ALLOW_PROD_LOGIN=1 with BASE=https://imzoneonline.com.'); process.exit(2); }
if (/imzoneonline.com/.test(BASE) && process.env.ALLOW_PROD_LOGIN !== '1') { console.error('Refusing to log in to production without ALLOW_PROD_LOGIN=1.'); process.exit(2); }
const ADMIN = process.env.ADMIN_PATH || '/control-room-8fj3k92jd';
const pw = JSON.parse(fs.readFileSync(process.env.STAFF_FILE, 'utf8'));
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const UA = { 'user-agent': 'Mozilla/5.0 homeX-verify' };
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const login = async (u, p) => {
  const r = await fetch(`${BASE}/api/admin-login`, { method: 'POST', headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const api = async (cookie, method, path, body) => {
  const h = { ...UA, cookie };
  if (method !== 'GET') {
    const t = (await (await fetch(`${BASE}/api/admin/csrf`, { headers: h })).json()).token;
    h['x-imzone-csrf'] = t; h['content-type'] = 'application/json';
  }
  const r = await fetch(`${BASE}${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

ok((await login('admin123', 'definitely-wrong-password-1')).status === 401, 'wrong password rejected (uniform 401)');
const o = await login('admin123', pw.admin123);
const m = await login('moderator123', pw.moderator123);
ok(o.status === 200 && !!o.cookie, 'owner admin123 signs in on the deployed site');
ok(m.status === 200 && !!m.cookie, 'moderator moderator123 signs in on the deployed site');
ok((await fetch(`${BASE}${ADMIN}/login`, { headers: UA })).status === 200, 'admin login page reachable at the hidden path');
ok((await fetch(`${BASE}/admin/login`, { headers: UA })).status === 404, 'canonical /admin path hidden (404)');

const snapO = await api(o.cookie, 'GET', '/api/admin/snapshot');
const snapM = await api(m.cookie, 'GET', '/api/admin/snapshot');
ok(snapO.status === 200 && snapO.json.products_count > 0, `owner snapshot (${snapO.json.products_count} products)`);
ok(snapM.status === 200, 'moderator can view products/orders');
ok((await api(m.cookie, 'GET', '/api/admin/health')).status === 403, 'moderator blocked from diagnostics');
ok((await api(o.cookie, 'GET', '/api/admin/health')).status === 200, 'owner diagnostics allowed');

// use a DRAFT product so nothing public changes
const { data: dp } = await sb.from('products').select('id,price,stock').eq('is_active', false).not('price', 'is', null).limit(1).single();
const { data: pubp } = await sb.from('products').select('id,stock').eq('is_active', true).gt('price', 0).gt('stock', 0).limit(1).single();
ok((await api(m.cookie, 'PATCH', `/api/admin/products/${dp.id}`, { price: 1 })).status === 403, 'moderator cannot edit prices');
ok((await api(m.cookie, 'PATCH', `/api/admin/products/${dp.id}`, { is_active: true })).status === 403, 'moderator cannot publish');
ok((await api(m.cookie, 'DELETE', `/api/admin/products/${dp.id}`)).status === 403, 'moderator cannot delete');
ok((await api(m.cookie, 'PATCH', '/api/admin/orders/00000000-0000-4000-8000-000000000000', { status: 'cancelled' })).status === 403, 'moderator cannot change order status');
ok((await api(m.cookie, 'POST', '/api/admin/categories', { name_en: 'x', name_ar: 'x', slug: 'x' })).status === 403, 'moderator cannot create categories');
const before = pubp.stock;
const adj = await api(m.cookie, 'POST', '/api/admin/inventory/adjust', { product_id: pubp.id, new_stock: before - 1, reason: 'staff verification (reverted)' });
ok(adj.status === 200, 'moderator can adjust stock');
const { data: after } = await sb.from('products').select('stock').eq('id', pubp.id).single();
ok(after.stock === before - 1, 'stock changed by moderator');
const { data: mv } = await sb.from('inventory_movements').select('actor,delta').eq('product_id', pubp.id).eq('reason', 'adjustment').order('id', { ascending: false }).limit(1);
ok(mv?.[0]?.delta === -1, 'audit: stock movement recorded');
await api(o.cookie, 'POST', '/api/admin/inventory/adjust', { product_id: pubp.id, new_stock: before, reason: 'staff verification revert' });

const newPrice = Number(dp.price) + 1;
const pe = await api(o.cookie, 'PATCH', `/api/admin/products/${dp.id}`, { price: newPrice });
ok(pe.status === 200, 'owner can edit price (draft product)');
await api(o.cookie, 'PATCH', `/api/admin/products/${dp.id}`, { price: Number(dp.price) });
const { data: fin } = await sb.from('products').select('price').eq('id', dp.id).single();
ok(Number(fin.price) === Number(dp.price), 'draft product price restored');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
