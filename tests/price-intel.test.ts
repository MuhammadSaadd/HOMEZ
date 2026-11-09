/* Price Intelligence matching/selection tests (pure functions; no network). */
import assert from 'node:assert/strict';
import { matchReasons, modelSpan, parsePrice, retryDelayMs, selectReference, type Observation, type ProductRef } from '../src/lib/priceIntel/match';
import { parseProductPage } from '../src/lib/priceIntel/sources';

const P = (o: Partial<ProductRef>): ProductRef => ({ id: 'p', sku: 'X', brand: 'VGR', model: 'V-633', name_en: 'VGR V-633 Shaver', price: 759, ...o });
const O = (o: Partial<Observation>): Observation => ({ source: 'Shop', url: 'https://x/' + Math.random(), title: 'VGR V-633 Shaver', price: 1000, available: true, observed_at: new Date().toISOString(), method: 'test', ...o });

// Exact-model formatting variants
assert.ok(modelSpan('VGR V633 shaver', 'V-633'), 'V633 = V-633');
assert.ok(modelSpan("De'Longhi Dedica EC685.BK", 'EC685BK'), 'EC685.BK = EC685BK');
assert.ok(modelSpan('Panasonic MCCG711 vacuum', 'MC-CG711'), 'MCCG711 = MC-CG711');
assert.equal(modelSpan('VGR V-6330 shaver', 'V-633'), null, 'V-6330 is not V-633');
assert.equal(modelSpan('Kenwood ZJM01', 'SJM01'), null, 'no fuzzy model equivalence');

// Bundle / variant / condition rejection
assert.ok(matchReasons(P({ model: 'V-196', name_en: 'VGR V-196 Clipper' }), O({ title: 'VGR Hair Clipper Kit V-196 + V-996' })).length, 'kit with another model rejected');
assert.ok(matchReasons(P({}), O({ title: 'VGR V-633 Shaver Renewed' })).some((r) => r === 'not new'));
assert.ok(matchReasons(P({ name_en: 'VGR V-633 Shaver Black' }), O({ title: 'VGR V-633 Shaver Red' })).some((r) => r === 'colour differs'));
assert.ok(matchReasons(P({ brand: 'Kenwood', model: 'BLM45', name_en: 'Kenwood blender 2 L' }), O({ title: 'Kenwood BLM45 blender 1.5 L' })).includes('capacity differs'));
assert.ok(matchReasons(P({}), O({ available: false })).includes('out of stock'));
assert.ok(matchReasons(P({ brand: 'Black+Decker', model: 'AF350', name_en: 'Black+Decker AF350 Air Fryer' }), O({ title: 'Black + Decker Aerofry AF350-B5' })).every((r) => r !== 'bundle wording'), 'brand "+" is not a bundle');
assert.deepEqual(matchReasons(P({}), O({})), [], 'clean exact match');

// Price parsing (current cash price only)
assert.equal(parsePrice('EGP 1,299.00'), 1299);
assert.equal(parsePrice('1.299'), 1299);
assert.equal(parsePrice(849), 849);
const page = '<script type="application/ld+json">{"@type":"Product","name":"VGR V-633","offers":{"price":"1099","availability":"https://schema.org/InStock"}}</script><span class="old-price">1300</span>';
assert.deepEqual(parseProductPage(page), { title: 'VGR V-633', price: 1099, available: true }, 'structured price, not the crossed-out one');

// Selection
let s = selectReference(P({}), [O({ source: 'A', price: 900 }), O({ source: 'B', price: 950 })]);
assert.ok(s.status === 'verified' && s.pick.price === 950 && s.savingsEgp === 191, 'highest credible positive');
s = selectReference(P({ price: 1000 }), [O({ source: 'A', price: 990 })]);
assert.equal(s.status, 'not_cheaper', 'no savings claim when homeX is not cheaper');
s = selectReference(P({ price: 620 }), [O({ source: 'A', price: 650 })]);
assert.ok(s.status === 'verified' && s.savingsEgp === 30, 'below 10% allowed');
s = selectReference(P({ price: 500 }), [O({ source: 'A', price: 900 })]);
assert.equal(s.status, 'outlier', 'single-source >30% not auto-approved');
s = selectReference(P({ price: 500 }), [O({ source: 'A', price: 900, official: true })]);
assert.equal(s.status, 'verified', 'official brand store >30% allowed');
s = selectReference(P({ price: 500 }), [O({ source: 'A', price: 900 }), O({ source: 'B', price: 880 })]);
assert.equal(s.status, 'verified', 'corroborated >30% allowed');
s = selectReference(P({ price: 600 }), [O({ source: 'A', price: 700 }), O({ source: 'B', price: 1400 })]);
assert.ok(s.status === 'verified' && s.pick.price === 700, 'wide spread uses the conservative cluster, not the high outlier');
s = selectReference(P({}), [O({ title: 'Other product V-999', price: 2000 })]);
assert.equal(s.status, 'no_match');
s = selectReference(P({ brand: 'Black+Decker', model: 'AF700', name_en: 'Black+Decker AF700 Air Fryer' }), [O({ title: 'Black + Decker AF700 5.8 Liter', price: 5369 }), O({ source: 'B', title: 'Black + Decker AF700 4.3 Liter', price: 5587 })]);
assert.equal(s.status, 'model_mismatch', 'conflicting capacities stay unresolved');

// Retry backoff (capped)
assert.equal(retryDelayMs(1), 600_000);
assert.equal(retryDelayMs(3), 2_400_000);
assert.equal(retryDelayMs(20), 86_400_000);
// Open Graph product meta fallback (Cairo Sales / PrestaShop): current final price, availability
{
  const og = parseProductPage('<meta property="og:title" content="Arzum Blender AR1032-BL" /><meta property="product:price:amount" content="2112.00" /><meta property="product:availability" content="instock"/>');
  assert.deepEqual(og, { title: 'Arzum Blender AR1032-BL', price: 2112, available: true });
  assert.equal(parseProductPage('<meta property="og:title" content="x" />'), null);
}

// International-warranty grey imports and Arabic colour words
assert.ok(matchReasons(P({}), O({ title: 'VGR V-633 Shaver ( International Warranty )' })).some((x) => x.includes('international')));
assert.ok(matchReasons(P({ sku: 'ARZUM-AR1147-RED', brand: 'Arzum', model: 'AR1147', name_en: 'Arzum Personal Blender AR1147, Red' }), O({ title: 'خلاط ارزوم AR1147 - أسود', vendor: 'Arzum' })).includes('colour differs'));

console.log('price intelligence: matching, selection, parsing, backoff ok');
