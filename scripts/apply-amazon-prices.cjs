// Apply verified Amazon.eg lowest prices from a reviewed plan file.
//   node scripts/apply-amazon-prices.cjs <price-plan.json> [--apply]
// Plan rows: { sku, new_price, old_price, amazon_url, seller, checked }. Only rows whose current DB price still equals
// old_price are changed (protects against concurrent edits). Compare-at prices are never created; a stale compare-at
// that would no longer be above the new price is cleared. Every change is audit-logged with its evidence.
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const APPLY = process.argv.includes('--apply');
const same = (a, b) => (a == null && b == null) || (a != null && b != null && Number(a) === Number(b));

(async () => {
  const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const { data: owner } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  let changed = 0, skipped = 0;
  for (const r of plan) {
    if (!(Number(r.new_price) > 0)) { skipped++; continue; }
    const { data: p, error } = await db.from('products').select('id,price,old_price_egp').eq('sku', r.sku).maybeSingle();
    if (error || !p) { console.log('MISSING', r.sku); skipped++; continue; }
    if (same(p.price, r.new_price)) continue;
    if (!same(p.price, r.old_price)) { console.log('SKIP changed since plan', r.sku, p.price, '!=', r.old_price); skipped++; continue; }
    const patch = { price: Number(r.new_price) };
    if (p.old_price_egp != null && !(Number(p.old_price_egp) > Number(r.new_price))) patch.old_price_egp = null;
    console.log(APPLY ? 'UPDATE' : 'DRY', r.sku, p.price, '->', r.new_price);
    if (!APPLY) { changed++; continue; }
    let q = db.from('products').update(patch).eq('id', p.id);
    q = p.price == null ? q.is('price', null) : q.eq('price', p.price);
    const { data: upd, error: e1 } = await q.select('id');
    if (e1) throw new Error(`${r.sku}: ${e1.message}`);
    if (!upd?.length) { console.log('SKIP concurrent change', r.sku); skipped++; continue; }
    await db.from('admin_audit_log').insert({ actor: owner.user_id, action: 'price.amazon_eg', record_table: 'products', record_id: p.id,
      detail: { sku: r.sku, from: p.price, to: Number(r.new_price), source: r.amazon_url, seller: r.seller, checked: r.checked } });
    changed++;
  }
  console.log(`${APPLY ? 'changed' : 'would change'} ${changed}; skipped ${skipped}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
