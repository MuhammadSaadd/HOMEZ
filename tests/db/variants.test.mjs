// Real-Postgres tests for color variants: stock/price rollup, checkout on a color, merge and unmerge, browser grants.
// Run like checkout.test.mjs: needs `embedded-postgres` and `pg` resolvable from this file's folder (copy the file
// next to a node_modules that has them) and HOMEX_ROOT=<repo root>.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const root = process.env.HOMEX_ROOT || path.resolve(import.meta.dirname, '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'homex-pg-'));
const port = Number(process.env.HOMEX_PG_PORT) || 55432; // outside Windows' Hyper-V reserved port ranges
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'pw', port, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'] });
let pass = 0;
let fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

// Platform-specific migrations (Storage bucket, pg_cron/pg_net/Vault) are not part of this schema test.
const SKIP = new Set(['20261019000400_product_media_bucket.sql', '20261202000100_geidea_reconcile_cron.sql']);

let a;
await server.initialise();
await server.start();
try {
  a = new pg.Client({ host: 'localhost', port, user: 'postgres', password: 'pw', database: 'postgres' });
  await a.connect();
  const stub = fs.readFileSync(path.join(root, 'tests/db/stub-supabase.sql'), 'utf8');
  await a.query(stub.slice(0, stub.indexOf('create table public.')));
  await a.query('create extension if not exists pg_trgm with schema extensions');
  const files = fs.readdirSync(path.join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (SKIP.has(f)) continue;
    const sql = fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8');
    const e = await err(() => a.query(sql));
    if (e) throw new Error(`${f}: ${e}`);
  }
  const variantsSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261213000100_color_variants.sql'), 'utf8');
  ok(!(await err(() => a.query(variantsSql))), 'all migrations apply; color_variants re-applies');
  const offersSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261214000100_color_offers.sql'), 'utf8');
  ok(!(await err(() => a.query(offersSql))), 'color_offers re-applies');
  await a.query(`insert into store_settings (key,value) values ('delivery','{"flat_fee_piastres":5000}') on conflict (key) do update set value=excluded.value`);

  const q1 = async (sql, args = []) => (await a.query(sql, args)).rows[0];
  const product = async (o = {}) => (await q1(
    `insert into products (name_en,name_ar,sku,price,client_approved,stock,stock_count,in_stock,is_active,image_url,images,specifications)
     values ($1,$2,$3,$4,true,$5,$5,$5>0,true,$6,$7,$8) returning id`,
    [o.name ?? 'Kettle', o.nameAr ?? 'غلاية', o.sku ?? `SKU-${randomUUID().slice(0, 6)}`, o.price ?? 500, o.stock ?? 5,
      o.image ?? null, JSON.stringify(o.images ?? []), JSON.stringify(o.specs ?? {})])).id;
  const prod = (id) => q1('select * from products where id=$1', [id]);
  const variant = (id) => q1('select * from product_variants where id=$1', [id]);

  // ---- rollup -------------------------------------------------------------------------------------------
  const p = await product({ price: 999, stock: 0 });
  const vA = (await q1(`insert into product_variants (product_id,variant_name,color,price,stock) values ($1,'Black','Black',100,3) returning id`, [p])).id;
  const vB = (await q1(`insert into product_variants (product_id,variant_name,color,price,stock) values ($1,'Red','Red',120,4) returning id`, [p])).id;
  let r = await prod(p);
  ok(r.has_variants === true && r.stock === 7 && r.stock_count === 7 && r.in_stock === true, 'product stock = sum of colors (3+4)');
  ok(Number(r.price) === 100, 'product price = cheapest color');
  await a.query('update product_variants set stock=0 where id=$1', [vA]);
  ok((await prod(p)).stock === 4, 'color stock change rolls up');
  await a.query('update product_variants set is_active=false where id=$1', [vB]);
  r = await prod(p);
  ok(r.stock === 0 && r.in_stock === false, 'inactive colors do not count; sold out when no active stock');
  await a.query('update product_variants set is_active=true, stock=4 where id=$1', [vB]);
  await a.query('update products set old_price_egp=110 where id=$1', [p]);
  ok(!(await err(() => a.query('update product_variants set price=150 where id=$1', [vA]))), 'raising color prices above compare-at does not violate the constraint');
  r = await prod(p);
  ok(Number(r.price) === 120 && r.old_price_egp === null, 'compare-at cleared when the from-price reaches it');
  const vC = (await q1(`insert into product_variants (product_id,variant_name,color,price,stock) values ($1,'White','White',null,1) returning id`, [p])).id;
  ok(Number((await prod(p)).price) === 120, 'price untouched while a color has no own price');
  await a.query('delete from product_variants where id=$1', [vC]);
  ok((await prod(p)).stock === 4, 'deleting a color rolls up');
  await a.query('update products set stock=99, stock_count=99, price=5 where id=$1', [p]);
  r = await prod(p);
  ok(r.stock === 4 && r.stock_count === 4 && Number(r.price) === 120 && Number(r.price_egp) === 120, 'direct product writes cannot break the color sum or from-price');

  // ---- "From" price = cheapest color a shopper can buy; each color has its own "was" price ----------------
  const fp = await product({ price: 999, stock: 0 });
  const fCheap = (await q1(`insert into product_variants (product_id,variant_name,color,price,stock,sort_order) values ($1,'Chrome','Chrome',100,2,0) returning id`, [fp])).id;
  const fDear = (await q1(`insert into product_variants (product_id,variant_name,color,price,stock,sort_order) values ($1,'Copper','Copper',130,2,1) returning id`, [fp])).id;
  await a.query('update product_variants set old_price_egp=110 where id=$1', [fCheap]);
  await a.query('update product_variants set old_price_egp=150 where id=$1', [fDear]);
  r = await prod(fp);
  ok(Number(r.price) === 100 && Number(r.old_price_egp) === 110 && Number(r.old_price) === 110, 'product shows the cheapest color and that color\'s own was-price');
  await a.query('update product_variants set stock=0 where id=$1', [fCheap]);
  r = await prod(fp);
  ok(Number(r.price) === 130 && Number(r.old_price_egp) === 150, 'cheapest color sold out: From price and was-price move to the next color');
  await a.query('update product_variants set stock=0 where id=$1', [fDear]);
  r = await prod(fp);
  ok(Number(r.price) === 100 && Number(r.old_price_egp) === 110 && r.in_stock === false, 'all sold out: back to the cheapest color');
  await a.query('update product_variants set stock=3 where id=$1', [fCheap]);
  await a.query('update product_variants set old_price_egp=90 where id=$1', [fCheap]);
  ok((await variant(fCheap)).old_price_egp === null && (await prod(fp)).old_price_egp === null, 'a was-price not above the color price is cleared');
  await a.query('update product_variants set price=160 where id=$1', [fDear]);
  ok((await variant(fDear)).old_price_egp === null, 'raising a color to its was-price clears it');
  await a.query('update products set old_price_egp=500 where id=$1', [fp]);
  ok((await prod(fp)).old_price_egp === null, 'product-level was-price cannot be set by hand on a product sold in colors');
  await a.query('update product_variants set old_price_egp=-5 where id=$1', [fDear]);
  ok((await variant(fDear)).old_price_egp === null, 'a negative was-price is cleared');
  ok((await err(() => a.query('update product_variants set price=1, old_price_egp=100000000 where id=$1', [fDear])))?.includes('product_variants_old_price_valid'), 'an absurd was-price is refused');

  // ---- stock adjustment ---------------------------------------------------------------------------------
  ok((await err(() => a.query('select adjust_stock($1,null,10,null,$2)', [p, 'x'])))?.includes('VARIANT_REQUIRED'), 'product-level stock edit refused when colors exist');
  await a.query('select adjust_stock($1,$2,6,null,$3)', [p, vA, 'count']);
  ok((await variant(vA)).stock === 6 && (await prod(p)).stock === 10, 'color stock adjustment rolls up (6+4)');

  // ---- checkout on a color ------------------------------------------------------------------------------
  const cust = { first_name: 'A', last_name: 'B', phone: '01012345678', address: 'x street', city: 'Cairo' };
  const order = async (lines) => {
    try { return { ok: (await q1('select create_order_atomic($1::jsonb) r', [JSON.stringify({ idempotency_key: randomUUID(), payment_method: 'cod', customer: cust, lines })])).r }; } catch (e) { return { err: e.message }; }
  };
  let o = await order([{ product_id: p, variant_id: vB, quantity: 3 }]);
  ok(o.ok && o.ok.subtotal_piastres === 36000, 'color price charged (3 x 120)');
  ok((await variant(vB)).stock === 1 && (await prod(p)).stock === 7, 'color stock deducted and product follows (6+1)');
  ok((await order([{ product_id: p, variant_id: vB, quantity: 2 }])).err === 'STOCK_UNAVAILABLE', 'cannot buy more than the color has');
  await a.query(`select transition_order_status($1,'cancelled',null,'test')`, [o.ok.order_id]);
  ok((await variant(vB)).stock === 4 && (await prod(p)).stock === 10, 'cancel restores the color and product');

  // ---- merge --------------------------------------------------------------------------------------------
  const black = await product({ name: 'Dedica EC685.BK, Black', nameAr: 'ديديكا – أسود', price: 8099, stock: 14, image: 'b1.webp', images: ['b1.webp', 'b2.webp'], specs: { 'Colour|اللون': 'Black|أسود', 'Pressure': '15 bar' } });
  const red = await product({ name: 'Dedica EC685.R, Red', nameAr: 'ديديكا – أحمر', price: 8199, stock: 3, image: 'r1.webp', images: ['r1.webp', 'r2.webp'], specs: { 'Colour|اللون': 'Red|أحمر', 'Pressure': '15 bar' } });
  await a.query(`insert into product_images (product_id,image_url,sort_order) values ($1,'b1.webp',1),($2,'r1.webp',1),($2,'r3.webp',2)`, [black, red]);
  const redBefore = await prod(red);
  const lockedOrder = await order([{ product_id: red, quantity: 1 }]);
  const plan = { primary_id: black, name_en: 'Dedica EC685', name_ar: 'ديديكا', members: [{ product_id: black, color: 'Black', color_ar: 'أسود' }, { product_id: red, color: 'Red', color_ar: 'أحمر' }] };
  ok((await err(() => a.query('select merge_products_into_variants($1::jsonb)', [JSON.stringify(plan)])))?.includes('MERGE_BLOCKED'), 'merge refused while a member has an open order');
  await a.query(`select transition_order_status($1,'cancelled',null,'test')`, [lockedOrder.ok.order_id]);
  ok((await err(() => a.query('select merge_products_into_variants($1::jsonb)', [JSON.stringify({ ...plan, primary_id: p })])))?.includes('MERGE_INVALID'), 'primary must be a member');

  const m = (await q1('select merge_products_into_variants($1::jsonb) r', [JSON.stringify(plan)])).r;
  const vars = (await a.query('select * from product_variants where product_id=$1 order by sort_order', [black])).rows;
  ok(vars.length === 2 && vars[0].color === 'Black' && vars[1].color_ar === 'أحمر', 'one color per member, in order, with Arabic labels');
  ok(vars[0].stock === 14 && vars[1].stock === 3 && Number(vars[1].price) === 8199 && vars[1].sku === redBefore.sku, 'each color keeps its stock, price and SKU');
  r = await prod(black);
  ok(r.name_en === 'Dedica EC685' && r.name_ar === 'ديديكا' && r.stock === 17 && Number(r.price) === 8099 && r.has_variants, 'primary renamed; stock 17; from-price 8099');
  ok(!('Colour|اللون' in r.specifications) && r.specifications.Pressure === '15 bar', 'color removed from specs, other specs kept');
  const redAfter = await prod(red);
  ok(redAfter.deleted_at && redAfter.is_active === false && redAfter.merged_into_product_id === black && redAfter.merged_into_variant_id === vars[1].id, 'red soft-deleted and points at its new color');
  ok(JSON.stringify(vars[1].images) === JSON.stringify(['r1.webp', 'r2.webp']) && vars[0].images[0] === 'b1.webp', 'each color keeps its public gallery (deduplicated)');
  const tagged = (await a.query('select image_url from product_images where product_id=$1 and variant_id=$2 order by sort_order', [black, vars[1].id])).rows.map((x) => x.image_url);
  ok(JSON.stringify(tagged) === JSON.stringify(['r1.webp', 'r3.webp']), 'red image records moved under the primary and tagged');
  ok((await q1(`select count(*)::int c from inventory_movements where reason='variant_merge'`)).c === 4, 'stock moves recorded');
  o = await order([{ product_id: black, variant_id: vars[1].id, quantity: 1 }]);
  ok(o.ok && (await variant(vars[1].id)).stock === 2, 'merged color is orderable');
  await a.query(`update orders set status='delivered' where id=$1`, [o.ok.order_id]);
  ok((await err(() => a.query('select merge_products_into_variants($1::jsonb)', [JSON.stringify(plan)])))?.includes('MERGE_INVALID'), 'merging the same group twice is refused');

  // ---- browser access -----------------------------------------------------------------------------------
  await a.query('set role anon');
  ok((await a.query('select color_ar, sku, sort_order, images, old_price_egp from product_variants where product_id=$1', [black])).rows.length === 2, 'browsers read color labels, galleries and was-prices');
  ok((await err(() => a.query('select merged_into_product_id from products limit 1')))?.includes('permission denied'), 'merge pointers are server-only');
  ok((await err(() => a.query('select merge_products_into_variants($1::jsonb)', ['{}'])))?.includes('permission denied'), 'browsers cannot merge');
  await a.query('reset role');

  // ---- unmerge ------------------------------------------------------------------------------------------
  const u = (await q1('select unmerge_product_variants($1) r', [m.merge_id])).r;
  ok(u.restored.length === 2, 'unmerge runs');
  r = await prod(black);
  const red2 = await prod(red);
  ok(r.name_en === 'Dedica EC685.BK, Black' && r.specifications['Colour|اللون'] === 'Black|أسود' && r.has_variants === false, 'primary name/specs restored');
  ok(red2.deleted_at === null && red2.is_active === true && red2.merged_into_product_id === null, 'red product back on sale');
  ok(r.stock === 14 && red2.stock === 2 && red2.in_stock === true, 'stock returns from each color (red sold one)');
  ok((await q1('select count(*)::int c from product_variants where product_id=$1', [black])).c === 0, 'colors removed');
  const imgs = (await a.query('select product_id, image_url from product_images where product_id = any($1) order by image_url', [[black, red]])).rows;
  ok(JSON.stringify(imgs.map((x) => [x.product_id === red ? 'R' : 'B', x.image_url])) === JSON.stringify([['B', 'b1.webp'], ['R', 'r1.webp'], ['R', 'r3.webp']]), 'image records back on their own products');
  ok((await err(() => a.query('select unmerge_product_variants($1)', [m.merge_id])))?.includes('MERGE_ALREADY_UNDONE'), 'cannot undo twice');
  ok(Number((await prod(red)).price) === 8199, 'red price restored');

  // ---- merge keeps the cheapest color's "was" price -------------------------------------------------------
  // Survivor Copper 11999 (was 12450); Chrome 10499 (was 10900). The product shows 10499, so "was" must be 10900.
  const copper = await product({ name: 'OK0060, Black/Copper', price: 11999 });
  const chrome = await product({ name: 'OK0060, Black/Chrome', price: 10499 });
  await a.query('update products set old_price_egp = 12450 where id=$1', [copper]);
  await a.query('update products set old_price_egp = 10900 where id=$1', [chrome]);
  await a.query(`insert into store_settings (key,value) values
    ('market_comparisons', $1::jsonb), ('regular_price_review', $2::jsonb)
    on conflict (key) do update set value=excluded.value`, [
    JSON.stringify({ items: { [copper]: { price: 13999 }, [chrome]: { price: 12999 }, untouched: { price: 1 } } }),
    JSON.stringify({ items: { [copper]: { regular: 12450, status: 'approved' } } })]);
  const wasMerge = (await q1('select merge_products_into_variants($1::jsonb) r', [JSON.stringify({ primary_id: copper, name_en: 'OK0060', name_ar: 'OK0060',
    members: [{ product_id: copper, color: 'Black/Copper' }, { product_id: chrome, color: 'Black/Chrome' }] })])).r;
  r = await prod(copper);
  ok(Number(r.price) === 10499 && Number(r.old_price_egp) === 10900, 'was-price follows the cheapest color (10900, not the survivor 12450)');
  const wasVars = (await a.query('select id, color, old_price_egp from product_variants where product_id=$1 order by sort_order', [copper])).rows;
  ok(Number(wasVars.find((v) => v.color === 'Black/Copper').old_price_egp) === 12450 && Number(wasVars.find((v) => v.color === 'Black/Chrome').old_price_egp) === 10900, 'each color keeps its own was-price (Copper 12450, Chrome 10900)');
  const items = async (key) => (await q1('select value from store_settings where key=$1', [key])).value.items;
  const copperVar = wasVars.find((v) => v.color === 'Black/Copper').id;
  const chromeVar = wasVars.find((v) => v.color === 'Black/Chrome').id;
  let mk = await items('market_comparisons');
  let rv = await items('regular_price_review');
  ok(mk[copperVar]?.price === 13999 && mk[chromeVar]?.price === 12999 && !mk[copper] && !mk[chrome] && mk.untouched?.price === 1, 'market comparisons moved to their colors (others untouched)');
  ok(rv[copperVar]?.regular === 12450 && !rv[copper], 'regular-price evidence moved to its color');
  await a.query('select unmerge_product_variants($1)', [wasMerge.merge_id]);
  r = await prod(copper);
  ok(Number(r.price) === 11999 && Number(r.old_price_egp) === 12450, 'undo restores the survivor\'s own was-price');
  mk = await items('market_comparisons');
  rv = await items('regular_price_review');
  ok(mk[copper]?.price === 13999 && mk[chrome]?.price === 12999 && !mk[copperVar] && rv[copper]?.regular === 12450 && mk.untouched?.price === 1, 'undo moves market comparisons and evidence back to the products');
  const plain = await product({ name: 'Grinder, Black', price: 500 });
  const plain2 = await product({ name: 'Grinder, White', price: 450 });
  await a.query('update products set old_price_egp = 600 where id=$1', [plain]);
  await q1('select merge_products_into_variants($1::jsonb) r', [JSON.stringify({ primary_id: plain, name_en: 'Grinder', name_ar: 'Grinder',
    members: [{ product_id: plain, color: 'Black' }, { product_id: plain2, color: 'White' }] })]);
  r = await prod(plain);
  ok(Number(r.price) === 450 && r.old_price_egp === null, 'no was-price when the cheapest color had none');

  // ---- CSV import with colors (apply_catalog_import) ------------------------------------------------------
  const actor = randomUUID();
  const csvOps = [
    { op: 'insert', fields: { sku: 'CSV-KET', name_en: 'CSV kettle', category_slug: 'kitchen-appliances', category_parent: 'Kitchen', price: 1500 } },
    { op: 'color', parent_sku: 'csv-ket', fields: { color: 'Black', color_ar: 'أسود', sku: 'CSV-KET-BK', price: 1400, images: ['bk.webp'] }, stock: 3 },
    { op: 'color', parent_sku: 'CSV-KET', fields: { color: 'Red', sku: 'CSV-KET-RD' }, stock: 2 },
  ];
  let res = (await q1('select apply_catalog_import($1::jsonb, $2, $3) r', [JSON.stringify(csvOps), actor, 'colors.csv'])).r;
  ok(res.inserted === 1 && res.colors === 2 && res.stock_changes === 2, 'CSV import creates a product and its colors in one call');
  const csvP = await q1(`select * from products where sku='CSV-KET'`);
  const csvColors = (await a.query('select * from product_variants where product_id=$1 order by sort_order', [csvP.id])).rows;
  ok(csvColors.length === 2 && csvColors[0].color === 'Black' && csvColors[0].color_ar === 'أسود' && csvColors[0].image === 'bk.webp' && csvColors[1].sort_order === 1, 'colors stored in file order with names, photos');
  ok(csvP.has_variants === true && csvP.stock === 5 && csvColors[0].stock === 3 && csvColors[1].stock === 2, 'color stock set through adjust_stock; product total = 5');
  ok((await q1(`select count(*)::int c from inventory_movements where product_id=$1 and variant_id is not null`, [csvP.id])).c === 2, 'color stock changes are in the inventory history');
  res = (await q1('select apply_catalog_import($1::jsonb, $2, $3) r', [JSON.stringify([
    { op: 'color', id: csvColors[1].id, fields: { price: 1300, color_ar: 'أحمر' }, stock: 6 },
  ]), actor, 'colors2.csv'])).r;
  const red3 = await variant(csvColors[1].id);
  ok(res.colors === 1 && Number(red3.price) === 1300 && red3.color_ar === 'أحمر' && red3.stock === 6 && red3.color === 'Red', 'CSV color update by id (price, Arabic name, stock)');
  ok((await prod(csvP.id)).stock === 9, 'product total follows the color update');
  const failMsg = await err(() => a.query('select apply_catalog_import($1::jsonb, $2, $3)', [JSON.stringify([
    { op: 'color', id: csvColors[0].id, fields: { price: 1 }, stock: 1 },
    { op: 'update', id: csvP.id, fields: {}, stock: 50 },
  ]), actor, 'bad.csv']));
  ok(failMsg?.includes('VARIANT_REQUIRED') && Number((await variant(csvColors[0].id)).price) === 1400, 'product-level stock on a colored product fails the whole file (nothing changed)');
  ok((await err(() => a.query('select apply_catalog_import($1::jsonb, $2, $3)', [JSON.stringify([
    { op: 'color', parent_sku: 'NO-SUCH', fields: { color: 'Blue' } },
  ]), actor, 'x.csv'])))?.includes('PARENT_NOT_FOUND'), 'color for an unknown product refused');

  // ---- removing the last color ----------------------------------------------------------------------------
  const lone = await product({ price: 300, stock: 0 });
  await a.query(`insert into product_variants (product_id,variant_name,color,price,stock) values ($1,'Blue','Blue',300,4), ($1,'Pink','Pink',300,1)`, [lone]);
  ok((await prod(lone)).stock === 5, 'two colors: product stock 5');
  await a.query('update product_variants set is_active=false where product_id=$1', [lone]);
  r = await prod(lone);
  ok(r.has_variants === false && r.stock === 0 && r.stock_count === 0 && r.in_stock === false, 'removing every color leaves no phantom product stock');
  await a.query('update products set stock=2, stock_count=2, in_stock=true where id=$1', [lone]);
  ok((await prod(lone)).stock === 2, 'owner can then set a product-level stock');
} catch (e) {
  fail++;
  console.log('FAIL (crash)', e.message);
} finally {
  await a?.end().catch(() => {});
  await server.stop();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
