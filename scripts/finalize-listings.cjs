// Owner-authorised catalog finalisation steps, each idempotent and audit-logged.
//   node scripts/finalize-listings.cjs <step> <plan.json> [--apply] [--baseline <products.json>]
// Steps:
//   create   {sku: {brand, model, source_workbook, source_sheet, source_row}}  -> inserts a draft only if the SKU does not exist
//   identity {sku: {brand, model, source_text, evidence, note}}               -> corrects brand/model; keeps the source mapping internally
//   price    [{sku, price, source}]                                          -> sets a client-sheet price ONLY where the price is empty
//   stock    [sku, ...] + --baseline                                         -> opening stock 15 via adjust_stock, only for SKUs that were
//                                                                               not published in the baseline and hold no stock yet
// Never deletes rows, never overwrites an existing price, never touches stock of previously published products.
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const [step, file] = process.argv.slice(2);
const APPLY = process.argv.includes('--apply');
const OPENING_STOCK = 15;
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

(async () => {
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { data: owner } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  const audit = (action, id, detail) => db.from('admin_audit_log').insert({ actor: owner.user_id, action, record_table: 'products', record_id: id, detail });
  const get = async (sku) => (await db.from('products').select('*').eq('sku', sku).maybeSingle()).data;
  let done = 0, skipped = 0;

  if (step === 'create') {
    for (const [sku, r] of Object.entries(plan)) {
      if (await get(sku)) { console.log('exists', sku); continue; }
      const row = { sku, slug: sku.toLowerCase(), name: `${r.brand} ${r.model}`, name_en: `${r.brand} ${r.model}`, brand: r.brand, model: r.model,
        model_normalized: norm(r.model), price: null, needs_price: true, price_strategy: 'pending', is_active: false, client_approved: false,
        activation_status: 'draft', needs_image: true, needs_review: true, image_permission_status: 'not_cleared',
        source_workbook: r.source_workbook, source_sheet: r.source_sheet, source_row: r.source_row, source_original_name: r.source_text ?? null };
      console.log(APPLY ? 'CREATE' : 'DRY create', sku);
      if (!APPLY) { done++; continue; }
      const { data, error } = await db.from('products').insert(row).select('id').single();
      if (error) throw new Error(`${sku}: ${error.message}`);
      await audit('product.create', data.id, { sku, source: `${r.source_workbook} row ${r.source_row}` });
      done++;
    }
  } else if (step === 'identity') {
    for (const [sku, r] of Object.entries(plan)) {
      const p = await get(sku);
      if (!p) { console.log('MISSING', sku); skipped++; continue; }
      if (p.brand === r.brand && p.model === r.model) { console.log('unchanged', sku); continue; }
      const note = `Identity resolved ${new Date().toISOString().slice(0, 10)}: source "${r.source_text}" -> ${r.brand} ${r.model}. ${r.note} Evidence: ${r.evidence}`;
      const patch = { brand: r.brand, model: r.model, model_normalized: norm(r.model),
        correction_notes: [p.correction_notes, note].filter(Boolean).join('\n'), source_original_name: p.source_original_name || r.source_text };
      console.log(APPLY ? 'IDENTITY' : 'DRY identity', sku, `${p.brand} ${p.model} -> ${r.brand} ${r.model}`);
      if (!APPLY) { done++; continue; }
      const { error } = await db.from('products').update(patch).eq('id', p.id);
      if (error) throw new Error(`${sku}: ${error.message}`);
      await audit('product.identity', p.id, { sku, from: { brand: p.brand, model: p.model }, to: { brand: r.brand, model: r.model }, evidence: r.evidence });
      done++;
    }
  } else if (step === 'price') {
    for (const r of plan) {
      const p = await get(r.sku);
      if (!p) { console.log('MISSING', r.sku); skipped++; continue; }
      if (p.price != null) { console.log('keep existing price', r.sku, p.price, '(sheet', r.price + ')'); skipped++; continue; }
      if (!(Number(r.price) > 0)) { skipped++; continue; }
      console.log(APPLY ? 'PRICE' : 'DRY price', r.sku, 'NA ->', r.price);
      if (!APPLY) { done++; continue; }
      const { data: upd, error } = await db.from('products').update({ price: Number(r.price), price_strategy: 'fixed', needs_price: false })
        .eq('id', p.id).is('price', null).select('id');
      if (error) throw new Error(`${r.sku}: ${error.message}`);
      if (!upd?.length) { console.log('SKIP concurrent change', r.sku); skipped++; continue; }
      await audit('price.client_sheet', p.id, { sku: r.sku, from: null, to: Number(r.price), source: r.source });
      done++;
    }
  } else if (step === 'stock') {
    const bi = process.argv.indexOf('--baseline');
    if (bi < 0) throw new Error('--baseline <products.json> is required');
    const base = new Map(JSON.parse(fs.readFileSync(process.argv[bi + 1], 'utf8')).map((p) => [p.sku, p]));
    for (const sku of plan) {
      const p = await get(sku);
      const b = base.get(sku);
      if (!p) { console.log('MISSING', sku); skipped++; continue; }
      if (b && b.is_active && b.client_approved) { console.log('was already live at baseline, stock untouched', sku); skipped++; continue; }
      if (!(p.is_active && p.client_approved)) { console.log('not published, no stock', sku); skipped++; continue; }
      const cur = p.stock_count ?? p.stock;
      if (cur != null && cur > 0) { console.log('already stocked', sku, cur); continue; }
      console.log(APPLY ? 'STOCK' : 'DRY stock', sku, `${cur ?? 'null'} -> ${OPENING_STOCK}`);
      if (!APPLY) { done++; continue; }
      const { error } = await db.rpc('adjust_stock', { p_product_id: p.id, p_variant_id: null, p_new_stock: OPENING_STOCK, p_actor: owner.user_id,
        p_reason: 'Owner instruction: opening stock 15 for newly published SKU (not a verified warehouse count)' });
      if (error) throw new Error(`${sku}: ${error.message}`);
      done++;
    }
  } else throw new Error(`unknown step ${step}`);
  console.log(`${step}: ${APPLY ? 'done' : 'would do'} ${done}; skipped ${skipped}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
