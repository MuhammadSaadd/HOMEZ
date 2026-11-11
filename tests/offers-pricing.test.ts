// Unified Offers & Pricing planner: blank = keep, CLEAR, stale rows, duplicates, one shown offer, 5% rule.
import assert from 'node:assert/strict';
import { buildRow, planEdits, planRow, parseOfferType, sanitizeEdits } from '../src/lib/offersPricing';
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
console.log(`offers-pricing: ${n} checks passed`);
