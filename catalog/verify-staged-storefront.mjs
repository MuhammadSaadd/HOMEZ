// Read-only smoke of a staged deployment. Usage: node catalog/verify-staged-storefront.mjs <base URL>
import * as cheerio from 'cheerio';
import { spawnSync } from 'node:child_process';

const base = process.argv[2];
const quick = process.argv.includes('--quick');
const target = base && new URL(base);
if (!target || target.origin !== base || target.protocol !== 'https:' ||
    !(/^[a-z0-9-]+\.vercel\.app$/i.test(target.hostname) || target.hostname === 'imzoneonline.com')) {
  throw new Error('Pass a plain HTTPS URL for the imzoneonline.com site or its Vercel deployment.');
}
function request(path, options = []) {
  if (!/^\/[a-zA-Z0-9/?=&-]*$/.test(path)) throw new Error(`Unsafe request path: ${path}`);
  const args = ['curl', `"${path}"`, '--deployment', base, '--', '--silent', '--user-agent', 'Mozilla/5.0-homeX-launch-smoke',
    '--include', ...options];
  const result = spawnSync(process.platform === 'win32' ? 'vercel.cmd' : 'vercel', args, {
    shell: process.platform === 'win32', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000,
  });
  if (result.error || result.status !== 0) throw new Error(`${path}: exit=${result.status}, ${result.error?.message || result.stderr || ''}, stdout=${result.stdout?.slice(0, 160)}`);
  const output = result.stdout.replace(/\r\r\n/g, '\r\n');
  const status = output.match(/^HTTP\/\S+\s+(\d{3})/m);
  const marker = output.search(/\r?\n\r?\n/);
  if (!status || marker < 0) throw new Error(`${path}: malformed HTTP response`);
  return { status: Number(status[1]), body: output.slice(marker + (output[marker] === '\r' ? 4 : 2)) };
}
const assert = (ok, message) => { if (!ok) throw new Error(message); console.log(`PASS ${message}`); };

const home = request('/');
assert(home.status === 200, 'homepage 200');
const $ = cheerio.load(home.body);
const categoryLinks = [...new Set($('a[href^="/products?category="][href*="child="]').map((_, a) => $(a).attr('href')).get())];
console.log(JSON.stringify({ title: $('title').text(), productLinks: $('a[href^="/products"]').length,
  categoryLinks: categoryLinks.length, heading: $('h2').first().text() }));
assert(categoryLinks.length === 19, `${categoryLinks.length} populated homepage category links`);
assert($('a[href="/products"]').length > 0, 'all-products navigation present');
if (quick) {
  const bodyText = $('body').text();
  assert(bodyText.includes('bilingual details and EGP prices where available'), 'homepage describes the current catalog state');
  assert(!bodyText.includes('Cash on delivery'), 'homepage does not promise disabled COD');
}

const index = request('/api/storefront/catalog-index');
assert(index.status === 200, 'catalog index 200');
const catalog = JSON.parse(index.body);
assert(catalog.ok && catalog.items.length === 104, `${catalog.items?.length} public catalog entries`);
const listing = request('/products');
assert(listing.status === 200, 'complete products page 200');
if (quick) assert(cheerio.load(listing.body)('body').text().includes('Ordering is currently unavailable.'), 'products page states ordering is unavailable');
const detail = request(`/products/${catalog.items[0].id}`);
assert(detail.status === 200, 'public product detail page 200');
if (!quick) for (const href of categoryLinks) {
    const response = request(href);
    assert(response.status === 200, `${href} 200`);
  }
const search = request('/api/storefront/product-search?q=V-001');
assert(search.status === 200, 'product search 200');
const admin = request('/api/admin/snapshot');
assert(admin.status === 401, 'anonymous admin API denied');
const checkout = request('/api/store/checkout', ['--request', 'POST', '--header', 'content-type:application/json', '--data', '{}']);
assert(checkout.status === 503, 'COD checkout remains disabled');
console.log('Staged storefront smoke complete.');
