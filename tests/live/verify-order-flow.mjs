// Controlled COD order on a REAL priced product: place -> owner sees it -> stock deducted once -> cancel restores once -> purge test rows.
//   STAFF_FILE=<path> BASE=<url> node --env-file=.env.local tests/live/verify-order-flow.mjs
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE;
if (!BASE) { console.error('Set BASE (a local production server, e.g. http://localhost:3101). Production login shares the client IP limiter (5/15 min) and would lock out the owner; to override set ALLOW_PROD_LOGIN=1 with BASE=https://imzoneonline.com.'); process.exit(2); }
if (/imzoneonline.com/.test(BASE) && process.env.ALLOW_PROD_LOGIN !== '1') { console.error('Refusing to log in to production without ALLOW_PROD_LOGIN=1.'); process.exit(2); }
const pw = JSON.parse(fs.readFileSync(process.env.STAFF_FILE, 'utf8'));
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const UA = { 'user-agent': 'Mozilla/5.0 homeX-verify' };
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };

const { data: p } = await sb.from('products').select('id,name_en,price,stock').eq('is_active', true).gt('price', 0).gte('stock', 2).limit(1).single();
const stock0 = p.stock;
const key = randomUUID();
const body = { items: [{ productId: p.id, quantity: 1 }], firstName: 'TEST', lastName: 'ORDER', phone: '01000000000', address: 'TEST address - verification, ignore', city: 'Cairo',
  paymentMethod: 'cod', idempotencyKey: key, subtotal: Number(p.price), shippingFee: 90, total: Number(p.price) + 90 };
const post = async () => { const r = await fetch(`${BASE}/api/store/checkout`, { method: 'POST', headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
const a = await post();
ok(a.status === 200 && a.json.orderId, `COD order placed on the deployed site (${a.status})`);
const b = await post();
ok(b.json.orderId === a.json.orderId, 'repeat request returns the same order (idempotent)');
const { data: s1 } = await sb.from('products').select('stock').eq('id', p.id).single();
ok(s1.stock === stock0 - 1, `stock deducted once (${stock0} -> ${s1.stock})`);

const lr = await fetch(`${BASE}/api/admin-login`, { method: 'POST', headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin123', password: pw.admin123 }) });
const cookie = (lr.headers.get('set-cookie') || '').split(';')[0];
const snap = await (await fetch(`${BASE}/api/admin/snapshot`, { headers: { ...UA, cookie } })).json();
const o = (snap.orders || []).find((x) => x.id === a.json.orderId);
const items = (snap.order_items || []).filter((i) => i.order_id === a.json.orderId);
ok(!!o && o.customer_name === 'TEST ORDER' && o.phone === '01000000000' && /TEST address/.test(o.address), 'owner sees the order with customer details');
ok(Number(o?.total) === Number(p.price) + 90 && Number(o?.shipping_fee) === 90 && items.length === 1, `total = price + 90 EGP shipping (${o?.total})`);
const csrf = (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { ...UA, cookie } })).json()).token;
const cancel = () => fetch(`${BASE}/api/admin/orders/${a.json.orderId}`, { method: 'PATCH', headers: { ...UA, cookie, 'x-imzone-csrf': csrf, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'cancelled' }) });
ok((await cancel()).status === 200, 'owner cancels the test order');
const { data: s2 } = await sb.from('products').select('stock').eq('id', p.id).single();
ok(s2.stock === stock0, 'cancellation restored stock');
ok((await cancel()).status === 409, 'second cancel refused (restore only once)');
const { data: s3 } = await sb.from('products').select('stock').eq('id', p.id).single();
ok(s3.stock === stock0, 'stock unchanged after second cancel');

// purge only this test order's rows
console.log(`order ${a.json.orderId} kept for purge via SQL`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
