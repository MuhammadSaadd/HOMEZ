// Compare-at discounts, public stock states and banner link/image validation.
import assert from 'node:assert/strict';
import { discountPercentOf, hasApprovedPrice, marketComparisonOf, marketLabels, marketRetailerOf, proposeRegularPrice, regularPriceTier, stockLabel, stockStateOf, validCompareAt } from '../src/lib/pricing';
import { normalizeProduct } from '../src/lib/storefrontNormalize';
import { normalizeBannerHref, validateBannerInput } from '../src/lib/banners';
import { NOVEMBER_CAMPAIGN_END_MS, countdownParts, isNovemberCampaignLive } from '../src/lib/campaign';

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => {
  n++;
  assert.deepEqual(a, b, m);
};

// Discounts
eq(discountPercentOf(800, 1000), 20, '800 vs 1000 -> 20%');
eq(discountPercentOf(999, 1000), 0, 'floor: 0.1% -> 0');
eq(discountPercentOf(667, 1000), 33, 'floor 33.3 -> 33');
eq(discountPercentOf(1000, 1000), 0, 'equal -> no discount');
eq(discountPercentOf(1000, 900), 0, 'lower compare -> no discount');
eq(discountPercentOf(0, 1000), 0, 'unpriced -> no discount');
eq(validCompareAt(500, null), null, 'missing compare');
eq(validCompareAt(8899, 9250), null, '3.8% saving is not shown (5% minimum)');
eq(validCompareAt(950, 1000), 1000, 'exactly 5% is shown');
eq(validCompareAt(500, -1), null, 'negative compare');

// Normalised products: compare-at only from genuine old_price_egp; market_price never becomes a discount
const p1 = normalizeProduct({ id: 'a', name: 'A', price: 800, old_price_egp: 1000, stock: 5 });
eq([p1.oldPrice, p1.discountPercent, p1.isOnSale], [1000, 20, true], 'genuine compare-at');
const p2 = normalizeProduct({ id: 'b', name: 'B', price: 800, market_price: 1200, stock: 5 });
eq([p2.oldPrice, p2.discountPercent, p2.isOnSale], [undefined, 0, false], 'market price is not a discount');
const p3 = normalizeProduct({ id: 'c', name: 'C', price: 800, old_price_egp: 700, stock: 5 });
eq([p3.oldPrice, p3.discountPercent], [undefined, 0], 'invalid compare-at ignored');
const p4 = normalizeProduct({ id: 'd', name: 'D', price: 800, stock: 0, in_stock: true });
eq(p4.inStock, false, 'authoritative stock 0 overrides stale in_stock flag');

// Stock states
eq([stockStateOf(0), stockStateOf(1), stockStateOf(2), stockStateOf(15), stockStateOf(-3)], ['sold_out', 'last_one', 'in_stock', 'in_stock', 'sold_out'], 'stock states');
eq([stockLabel('sold_out', false), stockLabel('sold_out', true)], ['Sold Out', 'نفدت الكمية'], 'sold out labels');
eq([stockLabel('last_one', false), stockLabel('last_one', true)], ['Only 1 left in stock', 'متبقي قطعة واحدة فقط'], 'last one labels');
eq([stockLabel('in_stock', false), stockLabel('in_stock', true)], ['In Stock', 'متوفر'], 'in stock labels');
eq(hasApprovedPrice({ price: 0 }), false, 'no price -> not purchasable');
eq(hasApprovedPrice({ price: 100, needsPrice: true }), false, 'needs price -> not purchasable');
eq(hasApprovedPrice({ price: 100, priceStrategy: 'contact' }), false, 'contact pricing -> not purchasable');
eq(hasApprovedPrice({ price: 100, priceStrategy: 'fixed' }), true, 'priced');

// Banner links and images
eq(normalizeBannerHref('/products?q=braun'), '/products?q=braun', 'relative path');
eq(normalizeBannerHref('https://imzoneonline.com/offers'), '/offers', 'own domain normalised');
eq(normalizeBannerHref('https://www.homex-eg.com/offers'), '/offers', 'homeX domain normalised');
eq(normalizeBannerHref('//evil.com'), null, 'protocol-relative rejected');
eq(normalizeBannerHref('javascript:alert(1)'), null, 'javascript rejected');
eq(normalizeBannerHref('https://evil.com/x'), null, 'external rejected');
eq(normalizeBannerHref('/a b'), null, 'whitespace rejected');
const SUPA = 'https://x.supabase.co';
const good = `${SUPA}/storage/v1/object/public/product-media/banners/abc-desktop.webp`;
eq(validateBannerInput({ desktop_image: good, cta_href: '/offers', title_en: 'Hi' }, SUPA).ok, true, 'valid banner');
eq(validateBannerInput({ desktop_image: 'https://evil.com/a.webp' }, SUPA).ok, false, 'foreign image rejected');
eq(validateBannerInput({ desktop_image: `${SUPA}/storage/v1/object/public/product-media/homex-final/x.webp` }, SUPA).ok, false, 'non-banner path rejected');
eq(validateBannerInput({ desktop_image: good, starts_at: '2026-12-02', ends_at: '2026-12-01' }, SUPA).ok, false, 'end before start rejected');
eq(validateBannerInput({ desktop_image: good, title_en: 'x'.repeat(121) }, SUPA).ok, false, 'title length');
eq(validateBannerInput({ desktop_image: good, cta_label_en: 'Shop', cta_href: '' }, SUPA).ok, false, 'button needs a link');

console.log(`pricing/stock/banners: ${n} checks passed`);

// Regular-price proposals (tier policy)
{
  eq(regularPriceTier(999).tier, 1, 'tier 1 below 1000');
  eq(regularPriceTier(1000).tier, 2, '1000 is middle tier');
  eq(regularPriceTier(15000).tier, 2, '15000 is middle tier');
  eq(regularPriceTier(15001).tier, 3, 'above 15000 is final tier');
  for (let p = 50; p <= 70000; p += p < 2000 ? 7 : 113) {
    const r = proposeRegularPrice(p, `SKU-${p}`);
    const t = regularPriceTier(p);
    if (!r.ok) { assert.ok(t.minIncrease / (p + t.minIncrease) > 0.3, `excluded only when min breaks 30% (${p})`); continue; }
    assert.ok(r.increase >= t.minIncrease && r.increase <= t.maxIncrease, `increase in range for ${p}: ${r.increase}`);
    assert.ok(r.percent <= 30, `<=30% for ${p}`);
    assert.equal(r.regular, Math.round(r.regular), 'whole EGP');
    assert.deepEqual(proposeRegularPrice(p, `SKU-${p}`), r, 'stable');
  }
  const ex = proposeRegularPrice(620, 'X');
  assert.ok(ex.ok && ex.increase >= 50 && ex.increase <= 250);
  console.log('regular-price proposals ok');
}

// Market comparisons
{
  const now = Date.parse('2026-11-08T12:00:00Z');
  const ref = { retailer: 'B.TECH', url: 'https://btech.com/en/p/x', price: 550, observedAt: '2026-11-08T10:00:00Z' };
  const c = marketComparisonOf(429, ref, now);
  assert.ok(c && c.difference === 121 && c.percent === 22 && !('retailer' in c), 'example 429 vs 550 = 121 EGP, 22%; no retailer passed through');
  assert.equal(marketComparisonOf(600, ref, now), null, 'no claim when homeX is not cheaper');
  assert.equal(marketComparisonOf(550, ref, now), null, 'no claim when equal');
  assert.ok(marketComparisonOf(429, { ...ref, observedAt: '2026-10-01T00:00:00Z' }, now), 'static snapshot: an older observation stays valid');
  assert.equal(marketComparisonOf(429, { ...ref, observedAt: '2027-06-01T00:00:00Z' }, now), null, 'future-dated observation rejected');
  const big = marketComparisonOf(300, ref, now);
  assert.ok(big && big.difference === 250 && big.percent === 45, 'verified >30% shows the actual percentage (no cap)');
  assert.equal(marketComparisonOf(620, { ...ref, price: 650 }, now), null, '5% minimum: 620 vs 650 = 4.6% is hidden');
  assert.equal(marketComparisonOf(9501, { ...ref, price: 10000 }, now), null, '4.99% is not eligible');
  assert.ok(marketComparisonOf(9500, { ...ref, price: 10000 }, now)?.percent === 5, '5.00% is eligible');
  assert.ok(marketComparisonOf(9499, { ...ref, price: 10000 }, now)?.percent === 5, '5.01% is eligible');
  assert.equal(marketLabels(false, { percent: 0 }).badge, 'Lower price', 'sub-1% shows a neutral badge, never 0%');
  assert.equal(marketComparisonOf(500, { ...ref, price: 549.6 }, now)?.difference, 50, 'rounded to whole EGP only');
  assert.equal(marketRetailerOf('https://www.amazon.eg/dp/B0'), 'Amazon.eg');
  assert.equal(marketRetailerOf('https://evil.example/btech.com'), null);
  assert.equal(marketRetailerOf('http://btech.com/x'), null);
  console.log('market comparisons ok');
}

// November campaign boundary (Africa/Cairo, UTC+2 in November)
{
  assert.equal(new Date(NOVEMBER_CAMPAIGN_END_MS).toISOString(), '2026-11-30T22:00:00.000Z', 'ends at 1 Dec 00:00 Cairo');
  assert.equal(isNovemberCampaignLive(Date.parse('2026-11-30T23:59:59+02:00')), true, 'live at 23:59:59 Cairo');
  assert.equal(isNovemberCampaignLive(Date.parse('2026-12-01T00:00:00+02:00')), false, 'over at 00:00 Cairo');
  assert.deepEqual(countdownParts(Date.parse('2026-11-30T23:59:59+02:00')), { total: 1, days: 0, hours: 0, minutes: 0, seconds: 1 });
  assert.equal(countdownParts(Date.parse('2026-12-02T00:00:00Z')).total, 0, 'never negative');
  const c = countdownParts(Date.parse('2026-11-08T22:00:00+02:00'));
  assert.ok(c.days === 22 && c.hours === 2 && c.minutes === 0 && c.seconds === 0, 'days/hours split');
  console.log('campaign countdown ok');
}
