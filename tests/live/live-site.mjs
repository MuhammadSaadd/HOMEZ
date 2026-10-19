// Live storefront test over HTTP against BASE (dev server or preview) + the real Supabase DB.
// Creates a clearly marked TEST product, searches it (model / brand / Arabic), buys it via /api/store/checkout, then deactivates it.
//   BASE=http://localhost:3100 node --env-file=.env.local tests/live/live-site.mjs
import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomBytes } from 'node:crypto';
import { makeVFetch } from './vfetch.mjs';

const BASE = process.env.BASE || 'http://localhost:3100';
const fetch = process.env.VCURL ? makeVFetch(BASE) : globalThis.fetch; // VCURL=1 reaches protected previews
const HDRS = process.env.EXTRA_HEADERS ? JSON.parse(process.env.EXTRA_HEADERS) : {};
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const tag = randomBytes(3).toString('hex').toUpperCase();
const model = `ZZT${tag}`;
const img = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-media/test/placeholder.jpg`;

const { data: p, error } = await sb.from('products').insert({
  sku: `TEST-SITE-${tag}`, brand: 'Zztestbrand', model, name: `TEST Zztestbrand ${model}`, name_en: `TEST Zztestbrand ${model}`, name_ar: `تست جهاز اختبار ${tag}`,
  price: 250, price_egp: 250, stock: 2, stock_count: 2, in_stock: true, is_active: true, client_approved: true, needs_price: false,
  category: 'personal-care', category_slug: 'personal-care', image_url: img }).select('id').single();
if (error) throw error;
const get = async (path) => { const r = await fetch(BASE + path, { headers: HDRS }); return { status: r.status, text: await r.text() }; };
try {
  await new Promise((r) => setTimeout(r, 1500));
  const bust = Date.now();
  for (const [label, q] of [['exact model', model], ['brand', 'Zztestbrand'], ['Arabic name', 'جهاز اختبار']]) {
    const r = await get(`/api/storefront/product-search?q=${encodeURIComponent(q)}&_=${bust}`);
    ok(r.status === 200 && r.text.includes(p.id), `search by ${label} finds the product (${r.status})`);
  }
  const home = await get('/');
  ok(home.status === 200, 'homepage 200');
  const pdp = await get(`/products/${p.id}`);
  ok(pdp.status === 200, 'product page route responds 200 (content is client-rendered; checked in browser)');

  const body = (extra = {}) => ({ items: [{ productId: p.id, quantity: 1 }], firstName: 'TEST', lastName: 'ORDER', phone: '01000000000', address: 'TEST address 1', city: 'Cairo',
    paymentMethod: 'cod', idempotencyKey: randomUUID(), subtotal: 250, shippingFee: 90, total: 340, ...extra });
  const post = async (b) => { const r = await fetch(BASE + '/api/store/checkout', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.1.1`, ...HDRS }, body: JSON.stringify(b) }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
  const { data: unp } = await sb.from('products').select('id').is('price', null).eq('is_active', true).limit(1).single();
  const ur = await post(body({ items: [{ productId: unp.id, quantity: 1 }], total: 90 }));
  ok(ur.status === 400, `visible unpriced product cannot be ordered via checkout API (${ur.status})`);
  const { data: unpStock } = await sb.from('products').select('stock').eq('id', unp.id).single();
  ok(unpStock.stock === null, 'unpriced product stock untouched');
  const b1 = body();
  const a = await post(b1);
  ok(a.status === 200 && a.json.ok && a.json.orderId, 'COD checkout via website API creates an order');
  const a2 = await post(b1);
  ok(a2.json.orderId === a.json.orderId, 'double-submit returns the same order');
  const { data: o } = await sb.from('orders').select('shipping_piastres,total_piastres,payment_method,status').eq('id', a.json.orderId).single();
  ok(o.shipping_piastres === 9000 && o.total_piastres === 34000 && o.payment_method === 'cod' && o.status === 'pending', 'order: 250 + 90 shipping = 340 EGP, COD, pending');
  ok((await post(body({ total: 1 }))).status === 409, 'forged client total rejected');
  const s1 = (await post(body())).status; const s2 = (await post(body())).status;
  ok(s1 === 409 && s2 === 409 || s1 === 200 && s2 === 409, `third unit sold out -> 409 (got ${s1},${s2})`);
  const { data: st } = await sb.from('products').select('stock').eq('id', p.id).single();
  ok(st.stock >= 0, `stock never negative (${st.stock})`);
} finally {
  await sb.from('orders').update({ is_test: true }).like('customer_name', 'TEST ORDER');
  await sb.from('products').update({ is_active: false, client_approved: false }).eq('id', p.id);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
