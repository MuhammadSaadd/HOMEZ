// Real-Postgres checkout/RLS/concurrency tests. Run: node tests/db/checkout.test.mjs
// Requires `embedded-postgres` and `pg` resolvable (see tests/db/README.md).
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const root = process.env.HOMEX_ROOT || path.resolve(import.meta.dirname, '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'homex-pg-'));
const port = 54329;
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'pw', port, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'] });
let pass = 0;
let fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };

const mk = async () => {
  const c = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'pw', database: 'postgres' });
  await c.connect();
  return c;
};
const rpc = async (c, p) => {
  try {
    const r = await c.query('select public.create_order_atomic($1::jsonb) r', [JSON.stringify(p)]);
    return { ok: r.rows[0].r };
  } catch (e) { return { err: e.message }; }
};

await server.initialise();
await server.start();
try {
  const a = await mk();
  const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261019000100_checkout_foundation.sql'), 'utf8');
  await a.query(fs.readFileSync(path.join(root, 'tests/db/stub-supabase.sql'), 'utf8'));
  await a.query(migration);
  await a.query(migration);
  ok(true, 'migration applies and re-applies');

  const seed = async (o = {}) => (await a.query(
    `insert into products (name_en,name_ar,price,client_approved,stock,in_stock,sku) values ($1,$2,$3,$4,$5,true,'S') returning id::text`,
    ['Test Kettle', 'غلاية', o.price ?? 500, o.approved ?? true, o.stock ?? 1])).rows[0].id;
  const stockOf = async (id) => (await a.query('select stock from products where id::text=$1', [id])).rows[0].stock;
  const cust = { first_name: 'A', last_name: 'B', phone: '01012345678', address: 'x street', city: 'Cairo' };
  const req = (lines, extra = {}) => ({ idempotency_key: randomUUID(), payment_method: 'cod', customer: cust, lines, ...extra });

  const p0 = await seed();
  let r = await rpc(a, req([{ product_id: p0, quantity: 1 }]));
  ok(r.err === 'DELIVERY_NOT_CONFIGURED', 'refuses when delivery settings missing');
  ok(await stockOf(p0) === 1, 'refusal rolls back (stock untouched)');

  await a.query(`insert into store_settings (key,value) values ('delivery','{"flat_fee_piastres":5000,"free_over_piastres":100000}')`);

  r = await rpc(a, req([{ product_id: p0, quantity: 1 }], { expected_total_piastres: 55000 }));
  ok(r.ok && r.ok.total_piastres === 55000 && r.ok.shipping_piastres === 5000, 'server totals in piastres (500 + 50)');
  ok(await stockOf(p0) === 0, 'stock deducted');
  ok((await a.query('select count(*)::int c from order_items where order_id=$1', [r.ok.order_id])).rows[0].c === 1, 'order item snapshot written');
  ok((await a.query('select count(*)::int c from order_status_history where order_id=$1', [r.ok.order_id])).rows[0].c === 1, 'status history row');
  ok((await a.query('select count(*)::int c from inventory_movements where order_id=$1 and delta=-1', [r.ok.order_id])).rows[0].c === 1, 'inventory movement row');

  r = await rpc(a, req([{ product_id: p0, quantity: 1 }]));
  ok(r.err === 'STOCK_UNAVAILABLE', 'sold-out rejected');

  const p1 = await seed({ stock: 5 });
  r = await rpc(a, req([{ product_id: p1, quantity: 1 }], { expected_total_piastres: 100 }));
  ok(r.err === 'TOTAL_MISMATCH', 'client total mismatch rejected');
  ok(await stockOf(p1) === 5, 'mismatch rolls back stock');

  r = await rpc(a, req([{ product_id: p1, quantity: 1 }, { product_id: p1, quantity: 1 }]));
  ok(r.ok && r.ok.subtotal_piastres === 100000 && r.ok.shipping_piastres === 0, 'duplicate lines aggregated, free shipping at threshold');
  ok(await stockOf(p1) === 3, 'aggregated deduction = 2');

  const pu = await seed({ approved: false });
  ok((await rpc(a, req([{ product_id: pu, quantity: 1 }]))).err === 'ORDER_ITEMS_INVALID', 'unapproved product rejected');
  const pn = (await a.query(`insert into products (name_en,price,client_approved,in_stock) values ('NoStock',100,true,true) returning id::text`)).rows[0].id;
  ok((await rpc(a, req([{ product_id: pn, quantity: 1 }]))).err === 'STOCK_UNAVAILABLE', 'untracked (NULL) stock is not orderable');
  ok((await rpc(a, req([{ product_id: p1, quantity: 100 }]))).err === 'ORDER_ITEMS_INVALID', 'quantity > 99 rejected');
  ok((await rpc(a, req([{ product_id: p1, quantity: 0 }]))).err === 'ORDER_ITEMS_INVALID', 'quantity 0 rejected');
  ok((await rpc(a, { ...req([{ product_id: p1, quantity: 1 }]), payment_method: 'online' })).err === 'PAYMENT_UNSUPPORTED', 'non-COD rejected');

  const v1 = (await a.query(`insert into product_variants (product_id,variant_name,price,stock) values ($1,'White',700,2) returning id::text`, [p1])).rows[0].id;
  const other = await seed({ stock: 3 });
  ok((await rpc(a, req([{ product_id: other, variant_id: v1, quantity: 1 }]))).err === 'ORDER_ITEMS_INVALID', 'variant of another product rejected');
  r = await rpc(a, req([{ product_id: p1, variant_id: v1, quantity: 2 }]));
  ok(r.ok && r.ok.subtotal_piastres === 140000, 'variant price used (2 x 700)');
  ok((await a.query('select stock from product_variants where id::text=$1', [v1])).rows[0].stock === 0, 'variant stock deducted');

  const p2 = await seed({ stock: 4 });
  const idem = req([{ product_id: p2, quantity: 1 }]);
  const r1 = await rpc(a, idem);
  const r2 = await rpc(a, idem);
  ok(r1.ok && r2.ok && r1.ok.order_id === r2.ok.order_id && r2.ok.replayed === true, 'repeated request returns same order');
  ok(await stockOf(p2) === 3, 'replay does not deduct twice');
  ok((await rpc(a, { ...idem, lines: [{ product_id: p2, quantity: 2 }] })).err === 'IDEMPOTENCY_CONFLICT', 'same key, different body rejected');

  const p3 = await seed({ stock: 2 });
  await a.query(`create function _boom() returns trigger language plpgsql as $$ begin raise exception 'BOOM'; end $$;
    create trigger _boom before insert on order_items for each row execute function _boom();`);
  r = await rpc(a, req([{ product_id: p3, quantity: 1 }]));
  await a.query('drop trigger _boom on order_items');
  ok(r.err === 'BOOM', 'forced line-insert failure surfaces');
  ok(await stockOf(p3) === 2, 'failure rolled back stock');
  ok((await a.query(`select count(*)::int c from orders where customer_name = 'A B' and id not in (select order_id::uuid from order_items)`)).rows[0].c === (await a.query(`select count(*)::int c from orders o where not exists (select 1 from order_items i where i.order_id = o.id::text)`)).rows[0].c, 'orphan headers counted consistently');
  ok((await a.query(`select count(*)::int c from orders o where not exists (select 1 from order_items i where i.order_id = o.id::text)`)).rows[0].c === 0, 'no orphan order headers');

  const p4 = await seed({ stock: 1 });
  const conns = await Promise.all(Array.from({ length: 12 }, mk));
  const res = await Promise.all(conns.map((c) => rpc(c, req([{ product_id: p4, quantity: 1 }]))));
  await Promise.all(conns.map((c) => c.end()));
  const won = res.filter((x) => x.ok).length;
  ok(won === 1 && res.filter((x) => x.err === 'STOCK_UNAVAILABLE').length === 11, `last unit: exactly 1 of 12 succeeded (won=${won})`);
  ok(await stockOf(p4) === 0, 'stock never negative');

  const p5 = await seed({ stock: 10 });
  const same = req([{ product_id: p5, quantity: 1 }]);
  const cs = await Promise.all(Array.from({ length: 8 }, mk));
  const rs = await Promise.all(cs.map((c) => rpc(c, same)));
  await Promise.all(cs.map((c) => c.end()));
  const ids = new Set(rs.filter((x) => x.ok).map((x) => x.ok.order_id));
  ok(ids.size === 1 && rs.every((x) => x.ok), `parallel same-key requests -> one order (${rs.map((x) => x.err || 'ok').join(',')})`);
  ok(await stockOf(p5) === 9, 'parallel same-key deducts once');

  const p6 = await seed({ stock: 3 });
  const o6 = (await rpc(a, req([{ product_id: p6, quantity: 2 }]))).ok.order_id;
  const tr = async (to) => { try { await a.query('select public.transition_order_status($1,$2,null,null)', [o6, to]); return 'ok'; } catch (e) { return e.message; } };
  ok(await tr('delivered') === 'TRANSITION_NOT_ALLOWED', 'pending -> delivered blocked');
  ok(await tr('confirmed') === 'ok', 'pending -> confirmed');
  ok(await tr('cancelled') === 'ok', 'confirmed -> cancelled');
  ok(await stockOf(p6) === 3, 'cancel restores stock');
  ok(await tr('confirmed') === 'TRANSITION_NOT_ALLOWED', 'cancelled is terminal');

  const upd = async (q) => { try { await a.query(q); return 'ok'; } catch { return 'blocked'; } };
  ok(await upd('update order_items set quantity = 99') === 'blocked', 'order_items immutable');
  ok(await upd('delete from order_status_history') === 'blocked', 'status history append-only');
  ok(await upd('update inventory_movements set delta = 5') === 'blocked', 'movements append-only');

  const denied = async (role, q) => {
    const c = await mk();
    try { await c.query(`set role ${role}`); await c.query(q); return 'allowed'; } catch { return 'denied'; } finally { await c.end(); }
  };
  ok(await denied('anon', `select public.create_order_atomic('{}'::jsonb)`) === 'denied', 'anon cannot call create_order_atomic');
  ok(await denied('authenticated', `select public.create_order_atomic('{}'::jsonb)`) === 'denied', 'authenticated cannot call create_order_atomic');
  ok(await denied('anon', `select public.transition_order_status('x','cancelled',null,null)`) === 'denied', 'anon cannot transition orders');
  ok(await denied('anon', 'select * from store_settings') === 'denied', 'anon cannot read settings');
  ok(await denied('anon', 'select * from checkout_idempotency') === 'denied', 'anon cannot read idempotency');
  ok(await denied('authenticated', 'select * from admin_audit_log') === 'denied', 'authenticated cannot read audit log');
  ok(await denied('anon', `insert into staff_profiles (user_id,role) values (gen_random_uuid(),'owner')`) === 'denied', 'anon cannot create staff');
  ok(await denied('authenticated', `insert into staff_profiles (user_id,role) values (gen_random_uuid(),'owner')`) === 'denied', 'authenticated cannot self-promote');
  await a.end();
} finally {
  await server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
