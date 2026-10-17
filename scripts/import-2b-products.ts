/**
 * 2B importer placeholder — **always dry-run** until DOM + dedupe hardened.
 *
 * npx tsx scripts/import-2b-products.ts
 */
import process from 'node:process';
import * as cheerio from 'cheerio';

const SOURCE_URL =
  process.argv.find((a) => /^https:\/\/2b/i.test(a)) ??
  'https://2b.com.eg/ar/home-appliances/kitchen-appliances.html';

async function main(): Promise<void> {
  console.log(JSON.stringify({
    importer: '2b-phase0',
    apply: false,
    message:
      'No database writes implemented. Completed audit-style preview only — follow scripts/audit-2b-kitchen-products.ts readiness gates before proceeding.',
    url: SOURCE_URL,
  }));
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 40000);
  try {
    const res = await fetch(SOURCE_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IM-ZONE-2b-preview/1.0)',
      },
      signal: ac.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const $ = cheerio.load(html);
    const links = $('a[href*=".html"]').length;
    const productsListed = $('li.product, .products .product-items .product-item').length;
    console.log(
      JSON.stringify(
        {
          preview: true,
          status: res.status,
          roughStats: {
            anchorHtmlLinks: links,
            productNodesHeuristic: productsListed,
          },
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.warn(String(error));
  }
  finally {
    clearTimeout(timer);
  }
}

void main();
