/**
 * Inspect 2b.com.eg listing HTML — audit only (no CSV / DB writes).
 *
 * npx tsx scripts/audit-2b-kitchen-products.ts
 */
import * as cheerio from 'cheerio';

const SOURCE_URL =
  process.argv.find((x) => x.startsWith('http')) ??
  'https://2b.com.eg/ar/home-appliances/kitchen-appliances.html';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; compatible; IM-ZONE-audit/1.1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

async function fetchHtml(uri: string): Promise<string> {
  const ac = new AbortController();
  const tid = setTimeout(() => ac.abort(), 45000);
  try {
    const res = await fetch(uri, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'ar,en;q=0.9',
      },
      redirect: 'follow',
      signal: ac.signal,
    });
    if (!res.ok) throw new Error(`${res.status} ${uri}`);
    return await res.text();
  } finally {
    clearTimeout(tid);
  }
}

function abs(base: URL, href: string | undefined): string | null {
  if (!href?.trim()) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

async function main() {
  const start = Date.now();
  const html = await fetchHtml(SOURCE_URL);
  const $ = cheerio.load(html);
  const base = new URL(SOURCE_URL);

  const cards: {
    title: string;
    href: string | null;
    image: string | null;
    priceText: string | null;
  }[] = [];

  const selectors = ['li.product', '.product-item-info', '[data-role="priceBox"]'];

  $('li.product, .products.list .product-item, .catalog-product-view .product-card').each((_, el) => {
    const node = $(el);
    let title =
      node.find('.product-item-name,.product-item-link,.product-title').first().text().trim()
      || node.find('.product-name,.name').first().text().trim();
    const a = node.find('a.product-item-photo,a[href*=".html"]').first().attr('href');
    const imgSrc =
      node.find('img').first().attr('data-src')
      || node.find('img').first().attr('src');
    let priceSlice = '';
    node.find('.price,[data-price-type]').each((__, p) => {
      priceSlice += ` ${$(p).text()} `;
    });
    cards.push({
      title: title || node.text().slice(0, 120),
      href: abs(base, node.find('a').first().attr('href')),
      image: abs(base, imgSrc),
      priceText: priceSlice.trim().replace(/\s+/g, ' ') || null,
    });
  });

  const paginationHints = $('a.page,.pages a,.pager a').length;
  let recommendation: 'import_not_recommended_yet' | 'import_candidate_phase2';
  let reason =
    'Parser coverage was heuristic; validating stable selectors and price extraction needs a supervised second pass.';
  const cleanCards = cards.filter((c) => c.title.trim().length > 5);
  const withPrice = cards.filter((c) => /\d[\d\s,.]*(?:EGP|LE|جنيه|E£)/i.test(c.priceText ?? ''));
  const withImage = cards.filter((c) => !!c.image);
  recommendation =
    cleanCards.length >= 8 && withPrice.length >= Math.min(8, Math.floor((cleanCards.length || 8) / 4))
      ? 'import_candidate_phase2'
      : 'import_not_recommended_yet';
  reason =
    recommendation === 'import_candidate_phase2'
      ? 'Counts look viable for a phased importer behind Elalfy; still audit duplicate keys + Arabic label variance manually.'
      : 'Low cardinality or ambiguous DOM — do not ship automated 2B import until selectors are tightened.';

  const report = {
    url: SOURCE_URL,
    fetchMs: Date.now() - start,
    heuristicSelectorsAttempted: selectors,
    paginationLinksFound: paginationHints,
    parsedCardCount: cards.length,
    saneTitleCount: cleanCards.length,
    withPriceSignals: withPrice.length,
    withImageUrl: withImage.length,
    recommendation,
    recommendationReason: reason,
    sample: cleanCards.slice(0, 15),
    categoryStrings: $('nav.breadcrumbs li,.breadcrumb a,.page-title,[class*="category"] span')
      .map((_, e) => $(e).text().trim())
      .get()
      .filter(Boolean)
      .slice(0, 30),
    missingComparedToTaxonomyNotes:
      'Map discovered strings to canonical IM ZONE parents manually; importer should not freestyle new parents.',
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
