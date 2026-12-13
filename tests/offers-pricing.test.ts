// Unified Offers & Pricing planner: blank = keep, CLEAR, stale rows, duplicates, one shown offer, 5% rule.
import assert from 'node:assert/strict';
import { buildRow, colorVersion, planEdits, planRow, parseOfferType, sanitizeEdits } from '../src/lib/offersPricing';
import { buildPricingWorkbook, parsePricingWorkbook } from '../src/lib/server/offersPricingExcel';
import ExcelJS from 'exceljs';
import { marketRetailerOf } from '../src/lib/pricing';

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const d = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
const url = 'https://btech.com/en/some-product';
const retailer = marketRetailerOf(url)!;
const both = buildRow({ id: ID, sku: 'A-1', brand: 'Br', model: 'M1', name: 'n', published: true, price: 900, compare_at: 1000,
  market: { price: 1000, retailer, url, observed_date: d, enabled: true, approval: 'approved' },
  discount: { regular: 1000, since: d, evidence: 'store price list 2', enabled: true } });
const marketOnly = buildRow({ id: ID2, sku: 'B-2', brand: 'Br', model: 'M2', name: 'n', published: true, price: 950, compare_at: null,
  market: { price: 1000, retailer, url, observed_date: d, enabled: true, approval: 'approved' }, discount: null });
let n = 0; const ok = (c: unknown, m: string) => { n++; assert.ok(c, m); };

ok(both.shown === 'DISCOUNT' && both.percent === 10, 'discount takes precedence');
ok(marketOnly.shown === 'MARKET' && marketOnly.percent === 5, 'market 5% shown');
// unchanged re-upload plans nothing
let p = planRow(both, { id: ID, version: both.version, price: 900, type: 'DISCOUNT', enabled: true, market_price: 1000, url, retailer, observed_date: d, previous_price: 1000, discount_since: d, discount_evidence: 'store price list 2' });
ok(p.changes.length === 0 && p.errors.length === 0, 'unchanged row = no change');
// blank keeps
p = planRow(both, { id: ID, version: both.version });
ok(p.changes.length === 0, 'blank keeps');
// price change keeps discount valid
p = planRow(both, { id: ID, version: both.version, price: 880 });
ok(p.errors.length === 0 && p.changes.some((c) => c.field === 'homeX price'), 'price edit');
// price above previous price is rejected
p = planRow(both, { id: ID, version: both.version, price: 1000 });
ok(p.errors.some((e) => /above the selling price/.test(e)), 'price >= previous rejected');
// switch to market disables discount
p = planRow(both, { id: ID, version: both.version, type: 'MARKET' });
ok(p.errors.length === 0 && p.next!.discount!.enabled === false && p.next!.market!.enabled === true, 'switch to market');
// stale version
p = planRow(both, { id: ID, version: 'old', price: 880 });
ok(p.errors.some((e) => /changed after/.test(e)), 'stale rejected');
// CLEAR market reference
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, market_price: null });
ok(p.next!.market === null && p.changes.some((c) => c.field === 'Market comparison'), 'CLEAR removes market');
// market below 5% cannot be enabled
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, market_price: 990 });
ok(p.errors.some((e) => /5%/.test(e)), '5% rule');
// price change that pushes market below 5% only warns
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, price: 960 });
ok(p.errors.length === 0 && p.warnings.some((w) => /hidden automatically/.test(w)), 'warn on auto-hide');
// retailer mismatch and bad URL
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, retailer: 'Noon Egypt' , url });
ok(p.errors.some((e) => /does not match the evidence URL/.test(e)), 'retailer mismatch');
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, url: 'https://example.com/x' });
ok(p.errors.some((e) => /allowed Egyptian retailer/.test(e)), 'bad url');
// SKU mismatch / duplicate / unknown
p = planRow(both, { id: ID, sku: 'WRONG', price: 880, version: both.version });
ok(p.errors.some((e) => /does not match/.test(e)), 'sku mismatch');
const plan = planEdits([both], [{ id: ID, price: 880, version: both.version }, { id: ID, price: 870, version: both.version }, { id: ID2, price: 1 }]);
ok(plan[0].errors.some((e) => /more than once/.test(e)) && plan[2].errors.includes('Unknown product ID.'), 'duplicates + unknown');
// discount needs evidence and date when newly added
p = planRow(marketOnly, { id: ID2, version: marketOnly.version, previous_price: 1100, type: 'DISCOUNT' });
ok(p.errors.some((e) => /evidence/.test(e)) && p.errors.some((e) => /since/.test(e)), 'new discount requires evidence');
ok(parseOfferType('homeX discount') === 'DISCOUNT' && parseOfferType('Market comparison') === 'MARKET' && parseOfferType('') === undefined, 'type parse');
ok(sanitizeEdits([{ id: 'x' }]) === null && sanitizeEdits([{ id: ID, price: '1,200' }])![0].price === 1200, 'sanitize');
// ---- Products sold in colors: one price per color, offers stay on the product ----
const ID3 = '33333333-3333-4333-8333-333333333333';
const V1 = '44444444-4444-4444-8444-444444444444';
const V2 = '55555555-5555-4555-8555-555555555555';
const colored = buildRow({ id: ID3, sku: 'C-3', brand: 'Br', model: 'M3', name: 'Kettle', published: true, price: 1000, compare_at: 1100,
  market: null, discount: { regular: 1100, since: d, evidence: 'store price list 3', enabled: true },
  colors: [
    { variant_id: V1, color: 'Black', sku: 'C-3-BK', price: 1000, version: colorVersion(1000) },
    { variant_id: V2, color: 'Red', sku: 'C-3-RD', price: 1050, version: colorVersion(1050) },
  ] });
p = planRow(colored, { id: ID3, version: colored.version, price: 900 });
ok(p.errors.some((e) => /sold in colors/.test(e)), 'product price is not editable when sold in colors');
p = planRow(colored, { id: ID3, version: colored.version, price: 1000 });
ok(p.errors.length === 0 && p.changes.length === 0, 'unchanged derived price is not an edit');
p = planRow(colored, { id: ID3, variant_id: V2, version: colorVersion(1050), price: 990 });
ok(p.errors.length === 0 && p.color_next?.price === 990 && p.color_next.from === 1050 && p.changes[0].field === 'Price (Red)', 'color price edit');
p = planRow(colored, { id: ID3, variant_id: V1, version: colorVersion(1000), price: 1100 });
ok(p.errors.length === 0 && !p.warnings.some((w) => /discount will be removed/.test(w)), 'no warning while another color stays below the previous price');
const pricier = { ...colored, colors: [colored.colors![0], { ...colored.colors![1], price: 1150, version: colorVersion(1150) }] };
p = planRow(pricier, { id: ID3, variant_id: V1, version: colorVersion(1000), price: 1100 });
ok(p.errors.length === 0 && p.warnings.some((w) => /discount will be removed/.test(w)), 'warns when the cheapest color reaches the previous price');
p = planRow(colored, { id: ID3, variant_id: V1, version: colorVersion(1000), price: 1000 });
ok(p.changes.length === 0 && p.errors.length === 0, 'unchanged color price = no change');
p = planRow(colored, { id: ID3, variant_id: V1, version: 'old', price: 999 });
ok(p.errors.some((e) => /changed after/.test(e)), 'stale color rejected');
p = planRow(colored, { id: ID3, variant_id: V1, version: colorVersion(1000), market_price: 2000 });
ok(p.errors.some((e) => /product row/.test(e)), 'offers refused on a color row');
p = planRow(colored, { id: ID3, variant_id: '66666666-6666-4666-8666-666666666666', price: 999 });
ok(p.errors.some((e) => /no longer exists/.test(e)), 'unknown color rejected');
p = planRow(colored, { id: ID3, variant_id: V1, version: colorVersion(1000), price: 0 });
ok(p.errors.some((e) => /whole number/.test(e)), 'zero color price rejected');
const cplan = planEdits([colored], [
  { id: ID3, variant_id: V1, price: 980, version: colorVersion(1000) },
  { id: ID3, variant_id: V2, price: 990, version: colorVersion(1050) },
  { id: ID3, variant_id: V2, price: 991, version: colorVersion(1050) },
  { id: ID3, version: colored.version, previous_price: 1200 },
]);
ok(!cplan[0].errors.length && cplan[1].errors.some((e) => /color appears more than once/.test(e)) && !cplan[3].errors.some((e) => /more than once/.test(e)), 'duplicates per color, product row separate');
ok(sanitizeEdits([{ id: ID3, variant_id: 'nope' }]) === null && sanitizeEdits([{ id: ID3, variant_id: V1, price: 5 }])![0].variant_id === V1, 'sanitize color id');

void (async () => {
  // Workbook round trip: color rows exported under the product, prices edited, offers locked on color rows.
  const buf = await buildPricingWorkbook([marketOnly, colored]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.getWorksheet('Prices & Offers')!;
  ok(ws.rowCount === 1 + 1 + 1 + 2, 'one row per product plus one per color');
  const head = (ws.getRow(1).values as unknown[]).map(String);
  const col = (h: string) => head.indexOf(h);
  ok(String(ws.getRow(4).getCell(col('Color')).value) === 'Black' && String(ws.getRow(4).getCell(col('Color ID (do not edit)')).value) === V1, 'color row carries color + id');
  ok(ws.getRow(4).getCell(col('Offer type')).protection?.locked !== false && ws.getRow(3).getCell(col('homeX selling price (EGP)')).protection?.locked !== false && ws.getRow(4).getCell(col('homeX selling price (EGP)')).protection?.locked === false, 'offer cells locked on color rows; derived price locked');
  let parsed = await parsePricingWorkbook(buf);
  let pl = planEdits([marketOnly, colored], parsed.edits);
  ok(parsed.rowErrors.length === 0 && pl.every((x) => !x.changes.length && !x.errors.length), 'unchanged re-upload plans nothing');
  ws.getRow(5).getCell(col('homeX selling price (EGP)')).value = 1020;
  parsed = await parsePricingWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
  pl = planEdits([marketOnly, colored], parsed.edits).filter((x) => x.changes.length || x.errors.length);
  ok(pl.length === 1 && pl[0].variant_id === V2 && pl[0].color_next?.price === 1020 && !pl[0].errors.length, 'edited color price round-trips');
  // A workbook exported before colors existed (no Color columns) is still accepted.
  const oldWb = new ExcelJS.Workbook();
  await oldWb.xlsx.load((await buildPricingWorkbook([marketOnly, both])) as unknown as ArrayBuffer);
  const oldWs = oldWb.getWorksheet('Prices & Offers')!;
  oldWs.spliceColumns(col('Color ID (do not edit)'), 2);
  parsed = await parsePricingWorkbook(Buffer.from(await oldWb.xlsx.writeBuffer()));
  ok(parsed.rowErrors.length === 0 && parsed.edits.length === 2 && parsed.edits.every((e) => !e.variant_id), 'old workbook layout still parses');
  console.log(`offers-pricing: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
