// Unified Offers & Pricing planner: blank = keep, CLEAR, stale rows, duplicates, one shown offer, 5% rule.
import assert from 'node:assert/strict';
import { buildColorRow, buildRow, planEdits, planRow, parseOfferType, sanitizeEdits } from '../src/lib/offersPricing';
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
// ---- Products sold in colors: each color has its own price and offers ----
const ID3 = '33333333-3333-4333-8333-333333333333';
const V1 = '44444444-4444-4444-8444-444444444444';
const V2 = '55555555-5555-4555-8555-555555555555';
const black = buildColorRow({ variant_id: V1, color: 'Black/Chrome', sku: 'C-3-BK', price: 10499, compare_at: 10900, market: null,
  discount: { regular: 10900, since: d, evidence: 'store price list 3', enabled: true } });
const red = buildColorRow({ variant_id: V2, color: 'Black/Copper', sku: 'C-3-CU', price: 11999, compare_at: null,
  market: { price: 13999, retailer, url, observed_date: d, enabled: true, approval: 'approved' }, discount: null });
const colored = buildRow({ id: ID3, sku: 'C-3-BK', brand: 'Arzum', model: 'OK0060', name: 'Okka', published: true, price: 10499, compare_at: 10900,
  market: null, discount: { regular: 10900, since: '', evidence: '', enabled: true }, colors: [black, red] });
ok(black.shown === 'NONE' && /below 5%/.test(black.hidden_reason) && black.type === 'DISCOUNT', 'color offer state is derived per color (3.7% discount hidden)');
ok(red.shown === 'MARKET' && red.savings === 2000, 'a color can show its own market comparison');
p = planRow(colored, { id: ID3, version: colored.version, price: 900 });
ok(p.errors.some((e) => /sold in colors/.test(e)), 'product price is not editable when sold in colors');
p = planRow(colored, { id: ID3, version: colored.version, price: 10499 });
ok(p.errors.length === 0 && p.changes.length === 0, 'unchanged derived price is not an edit');
p = planRow(colored, { id: ID3, version: colored.version, previous_price: 12000 });
ok(p.errors.some((e) => /each color row/.test(e)), 'product-row offers refused when sold in colors');
p = planRow(colored, { id: ID3, version: colored.version, type: 'NONE', enabled: false });
ok(p.errors.some((e) => /each color row/.test(e)), 'product-row offer switch refused when sold in colors');
p = planRow(colored, { id: ID3, variant_id: V2, version: red.version, price: 11800 });
ok(p.errors.length === 0 && p.color_next?.price === 11800 && p.color_next.from === 11999 && p.changes[0].field === 'homeX price (Black/Copper)', 'color price edit');
p = planRow(colored, { id: ID3, variant_id: V2, version: red.version, price: 13900 });
ok(p.errors.length === 0 && p.warnings.some((w) => /market saving is below/.test(w)), 'color price change checked against that color\'s market comparison');
p = planRow(colored, { id: ID3, variant_id: V2, version: red.version, previous_price: 13000, discount_since: d, discount_evidence: 'price list until November', type: 'DISCOUNT' });
ok(p.errors.length === 0 && p.next?.discount?.enabled && p.next.discount.regular === 13000 && p.next.market?.enabled === false
  && p.changes.some((c) => c.field === 'Previous homeX price (Black/Copper)'), 'a color gets its own documented discount');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, previous_price: 10000, discount_since: d, discount_evidence: 'price list until November', type: 'DISCOUNT' });
ok(p.errors.some((e) => /above the selling price/.test(e)), 'a color discount is validated against that color\'s price');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, market_price: 11500, url, observed_date: d, type: 'MARKET' });
ok(p.errors.length === 0 && p.next?.market?.enabled && p.next.discount?.enabled === false, 'a color gets its own market comparison');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, price: 10499 });
ok(p.changes.length === 0 && p.errors.length === 0, 'unchanged color price = no change');
p = planRow(colored, { id: ID3, variant_id: V1, version: 'old', price: 999 });
ok(p.errors.some((e) => /color was changed after/.test(e)), 'stale color rejected');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, price: null });
ok(p.errors.some((e) => /color price cannot be cleared/.test(e)), 'color price cannot be cleared');
p = planRow(colored, { id: ID3, variant_id: '66666666-6666-4666-8666-666666666666', price: 999 });
ok(p.errors.some((e) => /no longer exists/.test(e)), 'unknown color rejected');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, price: 0 });
ok(p.errors.some((e) => /whole number/.test(e)), 'zero color price rejected');
p = planRow(colored, { id: ID3, variant_id: V1, version: black.version, sku: 'C-3-BK', model: 'OK0060' });
ok(p.errors.length === 0, 'color SKU on a color row is not an identity mismatch');
const cplan = planEdits([colored], [
  { id: ID3, variant_id: V1, price: 10400, version: black.version },
  { id: ID3, variant_id: V2, price: 11900, version: red.version },
  { id: ID3, variant_id: V2, price: 11901, version: red.version },
  { id: ID3, version: colored.version, price: 10499 },
]);
ok(!cplan[0].errors.length && cplan[1].errors.some((e) => /color appears more than once/.test(e)) && !cplan[3].errors.some((e) => /more than once/.test(e)), 'duplicates per color, product row separate');
ok(sanitizeEdits([{ id: ID3, variant_id: 'nope' }]) === null && sanitizeEdits([{ id: ID3, variant_id: V1, price: 5 }])![0].variant_id === V1, 'sanitize color id');

void (async () => {
  // Workbook round trip: color rows exported under the product with their own offers; the product row is a summary.
  const buf = await buildPricingWorkbook([marketOnly, colored]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.getWorksheet('Prices & Offers')!;
  ok(ws.rowCount === 1 + 1 + 1 + 2, 'one row per product plus one per color');
  const head = (ws.getRow(1).values as unknown[]).map(String);
  const col = (h: string) => head.indexOf(h);
  ok(String(ws.getRow(4).getCell(col('Color')).value) === 'Black/Chrome' && String(ws.getRow(4).getCell(col('Color ID (do not edit)')).value) === V1, 'color row carries color + id');
  ok(ws.getRow(4).getCell(col('Offer type')).protection?.locked === false && ws.getRow(4).getCell(col('homeX selling price (EGP)')).protection?.locked === false, 'offer and price cells editable on color rows');
  ok(ws.getRow(3).getCell(col('Offer type')).protection?.locked !== false && ws.getRow(3).getCell(col('homeX selling price (EGP)')).protection?.locked !== false && !ws.getRow(3).getCell(col('Offer type')).value, 'summary row of a product sold in colors is locked and has no offer');
  ok(Number(ws.getRow(5).getCell(col('Market reference price (EGP)')).value) === 13999 && Number(ws.getRow(4).getCell(col('Previous homeX price (EGP)')).value) === 10900, 'each color row carries its own offers');
  let parsed = await parsePricingWorkbook(buf);
  let pl = planEdits([marketOnly, colored], parsed.edits);
  ok(parsed.rowErrors.length === 0 && pl.every((x) => !x.changes.length && !x.errors.length), 'unchanged re-upload plans nothing');
  ws.getRow(5).getCell(col('homeX selling price (EGP)')).value = 11800;
  ws.getRow(4).getCell(col('Previous homeX price (EGP)')).value = 'CLEAR';
  parsed = await parsePricingWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
  pl = planEdits([marketOnly, colored], parsed.edits).filter((x) => x.changes.length || x.errors.length);
  ok(pl.length === 2 && pl.every((x) => !x.errors.length), 'edited color rows plan cleanly');
  ok(pl.find((x) => x.variant_id === V2)?.color_next?.price === 11800, 'edited color price round-trips');
  ok(pl.find((x) => x.variant_id === V1)?.next?.discount === null, 'clearing one color\'s previous price round-trips');
  // A workbook exported before colors existed (no Color columns) is still accepted.
  const oldWb = new ExcelJS.Workbook();
  await oldWb.xlsx.load((await buildPricingWorkbook([marketOnly, both])) as unknown as ArrayBuffer);
  const oldWs = oldWb.getWorksheet('Prices & Offers')!;
  oldWs.spliceColumns(col('Color ID (do not edit)'), 2);
  parsed = await parsePricingWorkbook(Buffer.from(await oldWb.xlsx.writeBuffer()));
  ok(parsed.rowErrors.length === 0 && parsed.edits.length === 2 && parsed.edits.every((e) => !e.variant_id), 'old workbook layout still parses');
  console.log(`offers-pricing: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
