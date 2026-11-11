// Live, controlled Excel round-trip test for Offers & Pricing.
// Read-only on real products (export → re-import must plan zero changes); all writes happen on ONE temporary,
// unpublished test product that is deleted at the end. Run: npx tsx --tsconfig tests/tsconfig.live.json tests/live/offers-pricing-roundtrip.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ExcelJS from 'exceljs';

for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('=');
  if (i > 0 && !line.startsWith('#')) process.env[line.slice(0, i)] ??= line.slice(i + 1).replace(/^"|"$/g, '');
}

async function main() {
  const { getAdminServiceSupabase } = await import('@/lib/server/adminSupabase');
  const { loadPricingRows, applyPlan } = await import('@/lib/server/offersPricingStore');
  const { buildPricingWorkbook, parsePricingWorkbook } = await import('@/lib/server/offersPricingExcel');
  const { planEdits } = await import('@/lib/offersPricing');
  const admin = getAdminServiceSupabase();
  const log = (...a: unknown[]) => console.log('•', ...a);

  // 1. Unchanged round-trip over every real product: zero changes, zero errors.
  let rows = await loadPricingRows(admin);
  let parsed = await parsePricingWorkbook(await buildPricingWorkbook(rows));
  let plan = planEdits(rows, parsed.edits);
  assert.equal(parsed.rowErrors.length, 0, 'row errors on unchanged file');
  assert.equal(plan.filter((p) => p.changes.length || p.errors.length).length, 0, JSON.stringify(plan.filter((p) => p.changes.length || p.errors.length).slice(0, 3)));
  log(`unchanged export/import of ${rows.length} products → 0 changes, 0 errors`);
  const realBefore = new Map(rows.map((r) => [r.id, r.version]));

  // 2. Temporary unpublished test product.
  const sku = `ZZ-TEST-OFFERS-${Date.now()}`;
  const { data: created, error: cErr } = await admin.from('products').insert({
    sku, brand: 'TEST', model: 'TEST-OP1', name: 'TEST offers round-trip (auto-deleted)', name_en: 'TEST offers round-trip (auto-deleted)', name_ar: 'اختبار',
    price: 1000, stock_count: 0, is_active: false, client_approved: false, category: 'Blenders', category_slug: 'kitchen-appliances',
  }).select('id').single();
  if (cErr || !created) throw new Error(`could not create test product: ${cErr?.message}`);
  const id = created.id as string;
  log('created temporary unpublished test product', sku);
  const date = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);

  async function editWorkbook(fn: (ws: ExcelJS.Worksheet, r: number) => void, srcRows = rows) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildPricingWorkbook(srcRows)) as unknown as ArrayBuffer);
    const ws = wb.getWorksheet('Prices & Offers')!;
    let r = 0;
    ws.eachRow((row, n) => { if (row.getCell(1).value === id) r = n; });
    assert.ok(r > 1, 'test row present in export');
    fn(ws, r);
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  const col = (ws: ExcelJS.Worksheet, header: string) => { let c = 0; ws.getRow(1).eachCell((cell, n) => { if (cell.value === header) c = n; }); return c; };

  try {
    // 3. Price + new market comparison; plus a duplicated row and a row with a wrong SKU (both must be rejected).
    rows = await loadPricingRows(admin);
    const buf = await editWorkbook((ws, r) => {
      const set = (h: string, v: ExcelJS.CellValue) => { ws.getCell(r, col(ws, h)).value = v; };
      set('homeX selling price (EGP)', 950);
      set('Offer type', 'Market comparison'); set('Offer enabled (Yes/No)', 'Yes');
      set('Market reference price (EGP)', 1100); set('Evidence URL', 'https://btech.com/en/test-product'); set('Observation date (YYYY-MM-DD)', date);
      const dup = ws.addRow((ws.getRow(r).values as ExcelJS.CellValue[]).slice(1));
      dup.getCell(col(ws, 'homeX selling price (EGP)')).value = 900;
      const other = ws.getRow(2);
      other.getCell(col(ws, 'SKU')).value = 'WRONG-SKU';
      other.getCell(col(ws, 'homeX selling price (EGP)')).value = 1;
    });
    parsed = await parsePricingWorkbook(buf);
    plan = planEdits(rows, parsed.edits);
    const mine = plan.filter((p) => p.id === id);
    assert.equal(mine.length, 2);
    assert.ok(mine.every((p) => p.errors.some((e) => /more than once/.test(e))), 'duplicate rows rejected');
    const wrong = plan.find((p) => p.row === 2)!;
    assert.ok(wrong.errors.some((e) => /does not match/.test(e)), 'wrong SKU rejected');
    log('duplicate Product ID rows and SKU mismatch are rejected');

    // Same edit without the duplicate → preview shows the exact fields, then apply.
    parsed.edits = parsed.edits.filter((e) => e.id === id).slice(0, 1);
    plan = planEdits(rows, parsed.edits);
    assert.deepEqual(plan[0].errors, []);
    assert.deepEqual(plan[0].changes.map((c) => c.field).sort(), ['Market comparison', 'Market evidence URL', 'Market observation date', 'Market reference price', 'homeX price'].sort());
    let res = await applyPlan(admin, plan, rows, null as unknown as string, 'excel');
    assert.ok(res[0]?.ok, JSON.stringify(res));
    rows = await loadPricingRows(admin);
    let me = rows.find((x) => x.id === id)!;
    assert.equal(me.price, 950); assert.equal(me.shown, 'MARKET'); assert.equal(me.market?.price, 1100); assert.equal(me.market?.retailer, 'B.TECH');
    log('preview → apply: price 1000→950 and market comparison 1100 (B.TECH) saved; shown = MARKET, saving', me.percent + '%');

    // 4. Stale spreadsheet: export now, change the product elsewhere, then upload the old export.
    const staleBuf = await editWorkbook((ws, r) => { ws.getCell(r, col(ws, 'homeX selling price (EGP)')).value = 930; });
    res = await applyPlan(admin, planEdits(rows, [{ id, version: me.version, price: 940 }]), rows, null as unknown as string, 'editor');
    assert.ok(res[0]?.ok);
    rows = await loadPricingRows(admin);
    plan = planEdits(rows, (await parsePricingWorkbook(staleBuf)).edits.filter((e) => e.id === id));
    assert.ok(plan[0].errors.some((e) => /changed after/.test(e)), 'stale row rejected');
    log('stale export rejected after the product changed elsewhere (no overwrite)');

    // 5. Genuine homeX discount replaces the market comparison (only one shown); blank cells keep values.
    me = rows.find((x) => x.id === id)!;
    const discBuf = await editWorkbook((ws, r) => {
      const set = (h: string, v: ExcelJS.CellValue) => { ws.getCell(r, col(ws, h)).value = v; };
      set('Offer type', 'homeX discount'); set('Offer enabled (Yes/No)', 'Yes');
      set('Previous homeX price (EGP)', 1050); set('Previous price since (YYYY-MM-DD)', date); set('Previous price evidence', 'test price list (automated test)');
      set('Evidence URL', null); // blank → keep
    });
    plan = planEdits(rows, (await parsePricingWorkbook(discBuf)).edits.filter((e) => e.id === id));
    assert.deepEqual(plan[0].errors, []);
    res = await applyPlan(admin, plan, rows, null as unknown as string, 'excel');
    assert.ok(res[0]?.ok, JSON.stringify(res));
    rows = await loadPricingRows(admin);
    me = rows.find((x) => x.id === id)!;
    const { data: p1 } = await admin.from('products').select('price,old_price_egp,is_on_sale,stock_count,is_active,client_approved').eq('id', id).single();
    assert.equal(Number(p1!.old_price_egp), 1050); assert.equal(me.shown, 'DISCOUNT'); assert.equal(me.market?.enabled, false); assert.equal(me.market?.url, 'https://btech.com/en/test-product');
    assert.equal(p1!.stock_count, 0); assert.equal(p1!.is_active, false); assert.equal(p1!.client_approved, false);
    log('homeX discount 1050 → 940 enabled; market comparison disabled but kept (blank URL kept); stock/publication untouched');

    // 6. Invalid values: discount below 5%, bad date, bad URL.
    plan = planEdits(rows, [{ id, version: me.version, previous_price: 960 }, { id: rows[0].id, version: rows[0].version, observed_date: '2999-01-01', market_price: 99999, url: 'https://evil.example/x' }]);
    assert.ok(plan[0].errors.some((e) => /5%/.test(e)) && plan[1].errors.length >= 2, 'invalid values rejected');
    log('5% minimum, future date and non-allowed URL are rejected');

    // 7. CLEAR removes both references.
    const clearBuf = await editWorkbook((ws, r) => {
      ws.getCell(r, col(ws, 'Market reference price (EGP)')).value = 'CLEAR';
      ws.getCell(r, col(ws, 'Previous homeX price (EGP)')).value = 'CLEAR';
      ws.getCell(r, col(ws, 'Offer type')).value = 'None';
    });
    plan = planEdits(rows, (await parsePricingWorkbook(clearBuf)).edits.filter((e) => e.id === id));
    assert.deepEqual(plan[0].errors, []);
    res = await applyPlan(admin, plan, rows, null as unknown as string, 'excel');
    assert.ok(res[0]?.ok, JSON.stringify(res));
    rows = await loadPricingRows(admin);
    me = rows.find((x) => x.id === id)!;
    assert.equal(me.market, null); assert.equal(me.discount, null); assert.equal(me.shown, 'NONE'); assert.equal(me.compare_at, null);
    log('CLEAR removed the market comparison and the discount');
  } finally {
    // Cleanup: remove the test product and its settings entries (the audit log keeps the history).
    for (const key of ['market_comparisons', 'regular_price_review']) {
      const { data } = await admin.from('store_settings').select('value,updated_at').eq('key', key).single();
      const v = data!.value as { items: Record<string, unknown> };
      if (v.items[id]) { delete v.items[id]; await admin.from('store_settings').update({ value: v }).eq('key', key).eq('updated_at', data!.updated_at); }
    }
    const { error } = await admin.from('products').delete().eq('id', id);
    log(error ? `CLEANUP FAILED: ${error.message}` : 'temporary test product deleted');
  }
  // 8. Real products unchanged after the test.
  const after = await loadPricingRows(admin);
  const before = (await parsePricingWorkbook(await buildPricingWorkbook(after))).edits.length;
  assert.equal(after.filter((r) => r.sku.startsWith('ZZ-TEST')).length, 0);
  const changedReal = after.filter((r) => realBefore.get(r.id) !== r.version);
  assert.equal(changedReal.length, 0, `real products changed: ${changedReal.map((r) => r.sku).join(',')}`);
  log('all real products have identical price/offer state before and after');
  log(`done; ${before} real product rows still export cleanly`);
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
