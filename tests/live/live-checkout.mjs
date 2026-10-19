// Live integration test against the REAL Supabase project in .env.local (never prints keys).
// Creates clearly marked TEST data (sku TEST-LIVE-*, customer "TEST ORDER") and marks orders is_test.
//   node --env-file=.env.local tests/live/live-checkout.mjs
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const svc = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const cust = { first_name: 'TEST', last_name: 'ORDER', phone: '01000000000', address: 'TEST address', city: 'Cairo' };
const req = (lines, extra = {}) => ({ idempotency_key: randomUUID(), payment_method: 'cod', customer: cust, lines, ...extra });
const order = async (p) => { const { data, error } = await svc.rpc('create_order_atomic', { p }); return error ? { err: error.message } : { ok: data }; };
const stock = async (id) => (await svc.from('products').select('stock').eq('id', id).single()).data.stock;
const tag = Date.now().toString(36).toUpperCase();

const mk = async (n, o = {}) => (await svc.from('products').insert({
  sku: `TEST-LIVE-${tag}-${n}`, name_en: `TEST LIVE PRODUCT ${n}`, brand: 'TEST', price: 100, price_egp: 100, stock: 3, stock_count: 3,
  in_stock: true, is_active: true, client_approved: true, needs_price: false, ...o }).select('id').single()).data.id;

const pub = await mk('A');
const draft = await mk('DRAFT', { is_active: false, client_approved: false });
const unpriced = await mk('UNPRICED', { price: null, price_egp: null, needs_price: true });

// --- public access (anon) ---
const pubRows = (await anon.from('products').select('id,sku').in('id', [pub, draft, unpriced])).data ?? [];
ok(pubRows.length === 1 && pubRows[0].id === pub, 'anon sees only the published, priced product');
ok((await anon.from('products').select('source_notes').limit(1)).error !== null, 'anon cannot read source/provenance columns');
ok((await anon.from('products').update({ price: 1 }).eq('id', pub).select()).data?.length !== 1 && (await svc.from('products').select('price').eq('id', pub).single()).data.price === 100, 'anon cannot change price');
ok((await anon.from('products').update({ stock: 999 }).eq('id', pub)).error !== null || (await stock(pub)) === 3, 'anon cannot change stock');
ok((await anon.from('orders').select('id').limit(1)).data?.length === 0 || (await anon.from('orders').select('id').limit(1)).error !== null, 'anon cannot read orders');
ok((await anon.from('orders').insert({ customer_name: 'x' })).error !== null, 'anon cannot insert orders directly');
ok((await anon.rpc('create_order_atomic', { p: req([{ product_id: pub, quantity: 1 }]) })).error !== null, 'anon cannot call checkout RPC');
ok((await anon.rpc('adjust_stock', { p_product_id: pub, p_variant_id: null, p_new_stock: 99, p_actor: randomUUID(), p_reason: 'x' })).error !== null, 'anon cannot call adjust_stock');

// --- checkout ---
let r = await order(req([{ product_id: unpriced, quantity: 1 }]));
ok(r.err === 'ORDER_ITEMS_INVALID', 'unpriced draft cannot be purchased');
r = await order(req([{ product_id: draft, quantity: 1 }]));
ok(r.err === 'ORDER_ITEMS_INVALID', 'unpublished product cannot be purchased');
const k1 = req([{ product_id: pub, quantity: 1 }], { expected_total_piastres: 19000 });
r = await order(k1);
ok(r.ok && r.ok.subtotal_piastres === 10000 && r.ok.shipping_piastres === 9000 && r.ok.total_piastres === 19000, 'COD order: 100 + 90 EGP shipping = 190 EGP, no tax line');
const first = r.ok?.order_id;
const rep = await order(k1);
ok(rep.ok?.replayed === true && rep.ok.order_id === first, 'repeated request (same key) returns the same order');
ok(await stock(pub) === 2, 'stock deducted exactly once');
ok((await order({ ...k1, lines: [{ product_id: pub, quantity: 2 }] })).err === 'IDEMPOTENCY_CONFLICT', 'same key with different body rejected');
ok((await order(req([{ product_id: pub, quantity: 1 }], { expected_total_piastres: 1 }))).err === 'TOTAL_MISMATCH', 'client-forged total rejected');

// concurrency: 2 units left, 8 buyers
const rs = await Promise.all(Array.from({ length: 8 }, () => order(req([{ product_id: pub, quantity: 1 }]))));
const okN = rs.filter((x) => x.ok).length;
ok(okN === 2 && rs.filter((x) => x.err === 'STOCK_UNAVAILABLE').length === 6 && await stock(pub) === 0, `8 concurrent buyers, 2 units -> ${okN} orders, no oversell`);
// parallel duplicate submissions
const pd = await mk('B', { stock: 5, stock_count: 5 });
const kk = req([{ product_id: pd, quantity: 1 }]);
const dup = await Promise.all(Array.from({ length: 6 }, () => order(kk)));
ok(new Set(dup.filter((x) => x.ok).map((x) => x.ok.order_id)).size === 1 && await stock(pd) === 4, 'parallel duplicate submissions -> one order, one deduction');

// --- cancel / restore ---
const t1 = await svc.rpc('transition_order_status', { p_order_id: first, p_to: 'cancelled', p_actor: null, p_reason: 'live test' });
ok(!t1.error && await stock(pub) === 1, 'cancellation restores stock');
const t2 = await svc.rpc('transition_order_status', { p_order_id: first, p_to: 'cancelled', p_actor: null, p_reason: 'again' });
ok(t2.error?.message === 'TRANSITION_NOT_ALLOWED' && await stock(pub) === 1, 'second cancellation does not restore again');

// admin can view order
const ov = await svc.from('orders').select('reference,total_piastres,status').eq('id', first).maybeSingle();
ok(ov.data?.total_piastres === 19000, 'order visible server-side with correct total');

// mark test data
await svc.from('orders').update({ is_test: true }).like('customer_name', 'TEST ORDER');
await svc.from('products').update({ is_active: false, client_approved: false }).like('sku', `TEST-LIVE-${tag}-%`);
console.log(`\n${pass} passed, ${fail} failed (test products sku TEST-LIVE-${tag}-*, deactivated)`);
process.exit(fail ? 1 : 0);
