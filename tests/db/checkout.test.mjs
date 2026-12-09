// Real-Postgres checkout/RLS/concurrency tests. Run: node tests/db/checkout.test.mjs
// Requires `embedded-postgres` and `pg` resolvable (see DEVELOPER_HANDOVER.md section 4).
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
  const stub = fs.readFileSync(path.join(root, 'tests/db/stub-supabase.sql'), 'utf8');
  if (process.env.HOMEX_BASELINE) {
    // Real baseline schema instead of the minimal table stubs (platform roles/auth stub only).
    await a.query(stub.slice(0, stub.indexOf('create table public.')));
    await a.query(fs.readFileSync(path.join(root, 'supabase/migrations/20261019000050_baseline_schema.sql'), 'utf8'));
  } else {
    await a.query(stub);
  }
  await a.query(migration);
  await a.query(migration);
  const zoneMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261116000100_zone_shipping_fees.sql'), 'utf8');
  await a.query(zoneMigration);
  await a.query(zoneMigration);
  ok(true, 'migration applies and re-applies');
  if (process.env.HOMEX_BASELINE) {
    for (const f of ['20261019000200_launch_settings.sql', '20261019000300_staff_stock_rls.sql']) {
      await a.query(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
    }
    await a.query(`delete from store_settings where key='delivery'`);
  }

  const seed = async (o = {}) => (await a.query(
    `insert into products (name_en,name_ar,price,client_approved,stock,in_stock,is_active) values ($1,$2,$3,$4,$5,true,true) returning id::text`,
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
  const pn = (await a.query(`insert into products (name_en,price,client_approved,in_stock,is_active) values ('NoStock',100,true,true,true) returning id::text`)).rows[0].id;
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
  if (process.env.HOMEX_BASELINE) {
    // ---- staff roles: owner vs moderator (employee) ----
    const asUser = async (uid, q, params = []) => {
      const c = await mk();
      try {
        await c.query('set role authenticated');
        await c.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
        return { rows: (await c.query(q, params)).rows };
      } catch (e) { return { err: e.message }; } finally { await c.end(); }
    };
    const owner = randomUUID(), mod = randomUUID(), off = randomUUID(), rando = randomUUID();
    for (const u of [owner, mod, off, rando]) await a.query('insert into auth.users (id) values ($1)', [u]);
    await a.query(`insert into staff_profiles (user_id, role) values ($1,'owner'), ($2,'employee'), ($3,'employee')`, [owner, mod, off]);
    for (const cap of ['catalog.read', 'orders.read', 'customer_pii.read', 'inventory.adjust'])
      await a.query('insert into staff_permissions values ($1,$2), ($3,$2)', [mod, cap, off]);
    await a.query('update staff_profiles set is_active=false where user_id=$1', [off]);
    await a.query(`insert into store_settings (key,value) values ('delivery','{"flat_fee_piastres":9000}') on conflict (key) do update set value=excluded.value`);
    const ps = await seed({ stock: 15, price: 1000 });
    const oo = await rpc(a, req([{ product_id: ps, quantity: 2 }]));
    ok(oo.ok && oo.ok.shipping_piastres === 9000 && oo.ok.total_piastres === 209000, 'flat 90 EGP shipping, no tax line');
    const pz = await seed({ stock: 15, price: 1000 });
    const oz = await rpc(a, req([{ product_id: pz, quantity: 1 }], { shipping_piastres: 12000 }));
    ok(oz.ok && oz.ok.shipping_piastres === 12000 && oz.ok.total_piastres === 112000, 'server-resolved zone fee (120 EGP) charged');
    ok((await rpc(a, req([{ product_id: pz, quantity: 1 }], { shipping_piastres: 11000, expected_total_piastres: 109000 }))).err === 'TOTAL_MISMATCH', 'zone fee counted in total check');
    ok((await rpc(a, req([{ product_id: pz, quantity: 1 }], { shipping_piastres: '-1' }))).err === 'DELIVERY_NOT_CONFIGURED', 'negative zone fee rejected');
    ok((await rpc(a, req([{ product_id: pz, quantity: 1 }], { shipping_piastres: 200000 }))).err === 'DELIVERY_NOT_CONFIGURED', 'oversized zone fee rejected');
    // Soft archive: hides only; status, stock, items and totals untouched; audited; owner path via service role.
    await a.query(fs.readFileSync(path.join(root, 'supabase/migrations/20261117000100_order_archive.sql'), 'utf8'));
    const snap = async () => (await a.query(`select o.status, o.total_piastres, (select count(*)::int from order_items i where i.order_id = o.id::text) items, (select stock from products where id::text=$2) stock from orders o where o.id::text=$1`, [oz.ok.order_id, pz])).rows[0];
    const before = JSON.stringify(await snap());
    await a.query('select public.set_order_archived($1::uuid, true, $2::uuid)', [oz.ok.order_id, owner]);
    ok((await a.query('select archived_at is not null a, archived_by::text b from orders where id::text=$1', [oz.ok.order_id])).rows[0].a, 'order archived');
    ok(JSON.stringify(await snap()) === before, 'archive leaves status, totals, items and stock unchanged');
    let ea = 'ok'; try { await a.query('select public.set_order_archived($1::uuid, true, $2::uuid)', [oz.ok.order_id, owner]); } catch (e) { ea = e.message; }
    ok(ea === 'ARCHIVE_UNCHANGED', 'double archive rejected');
    await a.query('select public.set_order_archived($1::uuid, false, $2::uuid)', [oz.ok.order_id, owner]);
    ok((await a.query('select archived_at is null a from orders where id::text=$1', [oz.ok.order_id])).rows[0].a && JSON.stringify(await snap()) === before, 'order restored, records intact');
    ok((await a.query(`select count(*)::int c from admin_audit_log where record_id=$1 and action in ('order.archive','order.restore')`, [oz.ok.order_id])).rows[0].c === 2, 'archive + restore audited');
    ok((await asUser(mod, 'select public.set_order_archived($1::uuid, true, $2::uuid)', [oz.ok.order_id, mod])).err !== undefined, 'staff JWT cannot call set_order_archived');
    ok((await asUser(owner, 'select id from orders')).rows?.length >= 1, 'owner can read orders');
    ok((await asUser(mod, 'select id from orders')).rows?.length >= 1, 'moderator can read orders');
    ok((await asUser(off, 'select id from orders')).rows?.length === 0, 'deactivated staff sees no orders');
    ok((await asUser(rando, 'select id from orders')).rows?.length === 0, 'non-staff user sees no orders');
    ok((await asUser(mod, `update orders set status='cancelled'`)).err !== undefined, 'moderator cannot update orders directly');
    ok((await asUser(mod, `update products set price=1`)).err !== undefined, 'moderator cannot change prices directly');
    ok((await asUser(mod, `update products set stock=999`)).err !== undefined, 'moderator cannot write stock directly');
    ok((await asUser(mod, `delete from products`)).err !== undefined, 'moderator cannot delete products');
    ok((await asUser(mod, `select public.adjust_stock($1,null,5,$2,'x')`, [ps, mod])).err !== undefined, 'staff JWT cannot call adjust_stock directly');
    await a.query('select public.adjust_stock($1,null,5,$2,$3)', [ps, mod, 'recount']);
    ok(await stockOf(ps) === 5, 'adjust_stock sets quantity');
    ok((await a.query(`select count(*)::int c from inventory_movements where product_id=$1 and reason='adjustment' and actor=$2 and delta=-8`, [ps, mod])).rows[0].c === 1, 'adjustment movement recorded with actor');
    ok((await a.query(`select count(*)::int c from admin_audit_log where action='stock.adjust' and actor=$1`, [mod])).rows[0].c === 1, 'audit log row written');
    let e1 = 'ok'; try { await a.query('select public.adjust_stock($1,null,-1,$2,$3)', [ps, mod, 'x']); } catch (e) { e1 = e.message; }
    ok(e1 === 'INVALID_STOCK', 'negative stock rejected');
    // incomplete product cannot be bought; unpriced draft too
    const dr = (await a.query(`insert into products (name_en, needs_price, stock, in_stock, is_active, client_approved) values ('Draft', true, 15, true, true, true) returning id::text`)).rows[0].id;
    ok((await rpc(a, req([{ product_id: dr, quantity: 1 }]))).err === 'ORDER_ITEMS_INVALID', 'unpriced draft cannot be ordered');
  }
  await a.end();
} finally {
  await server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
