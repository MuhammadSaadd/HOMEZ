// Live staff-role test: creates two THROWAWAY auth users (random passwords, never printed), signs in through the
// real /api/admin-login of a running dev/preview server, exercises allowed + forbidden actions, then deletes them.
//   BASE=http://localhost:3100 node --env-file=.env.local tests/live/live-admin.mjs
import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomBytes } from 'node:crypto';
import { makeVFetch } from './vfetch.mjs';

const BASE = process.env.BASE || 'http://localhost:3100';
const fetch = process.env.VCURL ? makeVFetch(BASE) : globalThis.fetch; // VCURL=1 reaches protected previews
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const tag = randomBytes(4).toString('hex');
const mkUser = async (kind) => {
  const username = `t-${kind}-${tag}`, email = `staff-test-${tag}-${kind}@staff.homex.invalid`, password = randomBytes(18).toString('base64url') + 'aA1!';
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return { id: data.user.id, email, username, password };
};
const login = async (u, password = u.password) => {
  const r = await fetch(`${BASE}/api/admin-login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}` }, body: JSON.stringify({ username: u.username, password }) });
  const c = (r.headers.get('set-cookie') || '').split(';')[0];
  return { status: r.status, cookie: c };
};
const api = async (cookie, method, path, body) => {
  const h = { cookie };
  if (method !== 'GET') {
    const t = (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { cookie } })).json()).token;
    h['x-imzone-csrf'] = t; h['content-type'] = 'application/json';
  }
  const r = await fetch(`${BASE}${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return r.status;
};

const owner = await mkUser('owner'), mod = await mkUser('mod'), dead = await mkUser('dead'), plain = await mkUser('plain');
const created = [owner, mod, dead, plain];
try {
  await sb.from('staff_profiles').insert([{ user_id: owner.id, role: 'owner', is_active: true, username: owner.username }, { user_id: mod.id, role: 'employee', is_active: true, username: mod.username }, { user_id: dead.id, role: 'employee', is_active: false, username: dead.username }]);
  await sb.from('staff_permissions').insert(['catalog.read', 'orders.read', 'customer_pii.read', 'inventory.adjust'].map((capability) => ({ user_id: mod.id, capability })));
  const { data: p } = await sb.from('products').insert({ sku: `TEST-ADMIN-${tag}`, name_en: 'TEST ADMIN PRODUCT', price: 100, price_egp: 100, stock: 4, stock_count: 4, in_stock: true, is_active: false, client_approved: false }).select('id').single();

  ok((await api('', 'GET', '/api/admin/snapshot')) === 401, 'no cookie -> 401');
  ok((await login(owner, 'wrong-password-123')).status === 401, 'wrong password -> 401');
  ok((await login(plain)).status === 401, 'valid Supabase user without staff row -> 401');
  ok((await login({ username: 'no-such-user-x', password: 'whatever-123456' })).status === 401, 'unknown username -> 401 (uniform)');
  ok((await login(dead)).status === 401, 'deactivated staff -> 401');
  const o = await login(owner), m = await login(mod);
  ok(o.status === 200 && m.status === 200 && o.cookie && m.cookie, `owner and moderator sign in with individual accounts (${o.status}/${m.status})`);

  ok((await api(o.cookie, 'GET', '/api/admin/snapshot')) === 200, 'owner: snapshot 200');
  ok((await api(m.cookie, 'GET', '/api/admin/snapshot')) === 200, 'moderator: view products/orders 200');
  ok((await api(m.cookie, 'GET', '/api/admin/health')) === 403, 'moderator: health/security diagnostics 403');
  ok((await api(m.cookie, 'PATCH', `/api/admin/products/${p.id}`, { price: 1 })) === 403, 'moderator: price change 403');
  ok((await api(m.cookie, 'PATCH', `/api/admin/products/${p.id}`, { stock: 999 })) === 403, 'moderator: stock via product PATCH 403');
  ok((await api(m.cookie, 'DELETE', `/api/admin/products/${p.id}`)) === 403, 'moderator: delete product 403');
  ok((await api(m.cookie, 'PATCH', `/api/admin/orders/${randomUUID()}`, { status: 'cancelled' })) === 403, 'moderator: order status change 403');
  ok((await api(m.cookie, 'POST', '/api/admin/categories', { name_en: 'x', name_ar: 'x', slug: 'x' })) === 403, 'moderator: create category 403');
  ok((await api(m.cookie, 'POST', '/api/admin-product-image-upload')) === 403, 'moderator: image upload 403');
  ok((await api(m.cookie, 'POST', '/api/admin/inventory/adjust', { product_id: p.id, new_stock: 9, reason: 'live test recount' })) === 200, 'moderator: stock adjust 200');
  const { data: after } = await sb.from('products').select('stock,price').eq('id', p.id).single();
  ok(after.stock === 9 && Number(after.price) === 100, 'stock changed, price untouched');
  const { data: mv } = await sb.from('inventory_movements').select('delta,actor,reason').eq('product_id', p.id);
  ok(mv.length === 1 && mv[0].delta === 5 && mv[0].actor === mod.id, 'audit: movement recorded with moderator id');
  const { data: au } = await sb.from('admin_audit_log').select('action,actor').eq('record_id', p.id);
  ok(au.length === 1 && au[0].action === 'stock.adjust' && au[0].actor === mod.id, 'audit: log row recorded');
  ok((await api(m.cookie, 'POST', '/api/admin/inventory/adjust', { product_id: p.id, new_stock: -3 })) === 400, 'negative stock rejected');

  ok((await api(o.cookie, 'PATCH', `/api/admin/products/${p.id}`, { price: 120 })) === 200, 'owner: price change 200');
  ok((await api(o.cookie, 'GET', '/api/admin/health')) === 200, 'owner: health 200');

  // revocation takes effect without re-login
  await sb.from('staff_profiles').update({ is_active: false }).eq('user_id', mod.id);
  await new Promise((r) => setTimeout(r, 11_000));
  ok((await api(m.cookie, 'GET', '/api/admin/snapshot')) === 401, 'revoked moderator loses access on next request');
  await sb.from('products').update({ is_active: false }).eq('id', p.id);
} finally {
  for (const u of created) await sb.auth.admin.deleteUser(u.id);
}
console.log(`\n${pass} passed, ${fail} failed (throwaway users deleted)`);
process.exit(fail ? 1 : 0);
