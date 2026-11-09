import { parsePrice, modelSpan, type Observation } from '@/lib/priceIntel/match';
import { marketRetailerOf } from '@/lib/pricing';

/**
 * Source adapters for Price Intelligence. Only permitted, public access methods: Shopify /products.json feeds,
 * WooCommerce Store API, schema.org Product data on retailer product pages, and published sitemaps.
 * Per-host politeness delay, a per-run request budget, one retry on 429, and blocked responses are recorded
 * (never bypassed). Sites that block automation (Noon, Amazon, Jumia, Raya) are not crawled.
 */

const UA = 'Mozilla/5.0 (compatible; homeX-price-check/1.0; +https://www.homex-eg.com)';
const HOST_GAP_MS: Record<string, number> = { default: 2500, 'martegypt.com': 4000, 'www.vgrofficial-eg.com': 4000 };

export type FetchResult = { ok: true; status: number; text: string; url: string } | { ok: false; status: number; blocked: boolean; error: string };

export class SourceSession {
  private lastHit = new Map<string, number>();
  private hostBlocks = new Map<string, number>();
  requests = 0;
  failures: Record<string, number> = {};
  constructor(public maxRequests = 400, private deadline = Date.now() + 240_000) {}
  timeLeft() { return this.deadline - Date.now(); }

  private block(host: string, status: number, error: string): FetchResult {
    this.failures[host] = (this.failures[host] ?? 0) + 1;
    this.hostBlocks.set(host, (this.hostBlocks.get(host) ?? 0) + 1);
    return { ok: false, status, blocked: true, error };
  }

  async get(url: string, accept = 'text/html,application/json', timeoutMs = 25_000): Promise<FetchResult> {
    const host = new URL(url).hostname;
    // A host that refused us twice in this run is not asked again until the next run (no repeated failed requests).
    if ((this.hostBlocks.get(host) ?? 0) >= 2) return { ok: false, status: 0, blocked: true, error: 'host refused automated access earlier in this run (skipped)' };
    if (this.requests >= this.maxRequests) return { ok: false, status: 0, blocked: false, error: 'run request budget reached' };
    for (let attempt = 0; attempt < 2; attempt++) {
      const gap = HOST_GAP_MS[host] ?? HOST_GAP_MS.default;
      const wait = (this.lastHit.get(host) ?? 0) + gap - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (this.timeLeft() < 5000) return { ok: false, status: 0, blocked: false, error: 'run time budget reached' };
      this.lastHit.set(host, Date.now());
      this.requests++;
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA, accept, 'accept-language': 'en-US,en;q=0.9,ar;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
        if (r.status === 429 && attempt === 0) { await new Promise((res) => setTimeout(res, 15_000)); continue; }
        if (r.status === 403 || r.status === 429) return this.block(host, r.status, `HTTP ${r.status}`);
        if (r.status !== 200) {
          this.failures[host] = (this.failures[host] ?? 0) + 1;
          return { ok: false, status: r.status, blocked: false, error: `HTTP ${r.status}` };
        }
        const text = await r.text();
        if (/captcha|cf-chl|Attention Required/i.test(text.slice(0, 4000)) && !/application\/ld\+json/.test(text)) {
          return this.block(host, 200, 'bot protection page (not bypassed)');
        }
        return { ok: true, status: 200, text, url: r.url };
      } catch (e) {
        this.failures[host] = (this.failures[host] ?? 0) + 1;
        return { ok: false, status: 0, blocked: false, error: e instanceof Error ? e.message : 'fetch failed' };
      }
    }
    return this.block(host, 429, 'rate limited');
  }
}

/* ---------- Feed sources (whole catalogue per run, cached in memory for the run) ---------- */

type FeedSource = { name: string; kind: 'shopify'; base: string; path: string; officialBrand?: string } | { name: string; kind: 'woo'; base: string; search: string[] };
export const FEED_SOURCES: FeedSource[] = [
  { name: 'VGR Official Egypt', kind: 'shopify', base: 'https://www.vgrofficial-eg.com', path: '/products.json', officialBrand: 'vgr' },
  { name: 'Mart Egypt', kind: 'shopify', base: 'https://martegypt.com', path: '/products.json' },
  { name: 'Dream 2000', kind: 'shopify', base: 'https://dream2000.com', path: '/products.json' },
  { name: 'Arzum Egypt', kind: 'woo', base: 'https://arzumegypt.com', search: [''] },
  { name: 'El Alfy', kind: 'woo', base: 'https://elalfyeg.com', search: ['briva'] },
  { name: 'Elogail', kind: 'woo', base: 'https://elogailonlineshop.com', search: ['vgr'] },
  { name: 'Fiction', kind: 'woo', base: 'https://fictioneg.com', search: ['briva', 'kenwood', 'arzum', 'delonghi'] },
];

export type FeedItem = Observation & { officialBrand?: string };

function safeJson(text: string): unknown { try { return JSON.parse(text); } catch { return null; } }

export async function loadFeeds(s: SourceSession, log: (m: string) => void): Promise<FeedItem[]> {
  const out: FeedItem[] = [];
  const now = new Date().toISOString();
  for (const src of FEED_SOURCES) {
    if (src.kind === 'shopify') {
      for (let page = 1; page <= 12; page++) {
        const r = await s.get(`${src.base}${src.path}?limit=250&page=${page}`, 'application/json');
        if (!r.ok) { log(`${src.name} page ${page}: ${r.error}`); break; }
        const j = safeJson(r.text) as { products?: Array<Record<string, unknown>> } | null;
        const prods = j?.products ?? [];
        for (const p of prods) {
          const variants = (p.variants as Array<Record<string, unknown>>) ?? [];
          for (const v of variants) {
            out.push({ source: src.name, method: 'shopify_feed', vendor: String(p.vendor ?? ''), officialBrand: src.officialBrand,
              title: `${p.title}${v.title && v.title !== 'Default Title' ? ` - ${v.title}` : ''}`, price: parsePrice(v.price), available: v.available === true,
              url: `${src.base}/products/${p.handle}${variants.length > 1 ? `?variant=${v.id}` : ''}`, observed_at: now });
          }
        }
        if (prods.length < 250) break;
      }
    } else {
      for (const term of src.search) {
        for (let page = 1; page <= 10; page++) {
          const r = await s.get(`${src.base}/wp-json/wc/store/v1/products?per_page=100&page=${page}&search=${encodeURIComponent(term)}`, 'application/json');
          if (!r.ok) { log(`${src.name} ${term} p${page}: ${r.error}`); break; }
          const arr = safeJson(r.text);
          if (!Array.isArray(arr)) break;
          for (const p of arr as Array<Record<string, any>>) {
            const div = 10 ** Number(p.prices?.currency_minor_unit ?? 0);
            out.push({ source: src.name, method: 'woo_store_api', title: String(p.name ?? '').replace(/&#8211;/g, '-').replace(/&amp;/g, '&'),
              price: Number(p.prices?.price) / div, available: p.is_in_stock === true && p.is_purchasable !== false, url: String(p.permalink ?? ''), observed_at: now });
          }
          if (arr.length < 100) break;
        }
      }
    }
  }
  return out;
}

/* ---------- Product pages (schema.org Product JSON-LD) ---------- */

export function retailerFromUrl(url: string): string {
  const h = new URL(url).hostname.replace(/^www\./, '');
  return ({ 'btech.com': 'B.TECH', '2b.com.eg': '2B Egypt', 'cairosales.com': 'Cairo Sales' } as Record<string, string>)[h] ?? marketRetailerOf(url) ?? h;
}

/** Current price from structured data only (2B's JSON-LD price is its final price; crossed-out prices are not read). */
export function parseProductPage(html: string): { title: string; price: number; available: boolean } | null {
  const blocks = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g) || [];
  for (const b of blocks) {
    const j = safeJson(b.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
    const list = Array.isArray(j) ? j : ((j as any)?.['@graph'] ?? [j]);
    for (const x of list as any[]) {
      if (!x || x['@type'] !== 'Product') continue;
      const off = Array.isArray(x.offers) ? x.offers[0] : x.offers ?? {};
      return { title: String(x.name ?? ''), price: parsePrice(off.price ?? off.lowPrice), available: /InStock/i.test(String(off.availability ?? '')) };
    }
  }
  // Fallback: Open Graph product meta (PrestaShop, e.g. Cairo Sales). product:price:amount is the current final price
  // (after any reduction), never the crossed-out regular price.
  const meta = (prop: string) => html.match(new RegExp(`<meta[^>]+property="${prop}"[^>]+content="([^"]*)"`, 'i'))?.[1];
  const amount = meta('product:price:amount');
  const title = meta('og:title');
  if (amount && title) {
    const decoded = title.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
    return { title: decoded, price: parsePrice(amount), available: /in\s*stock|instock/i.test(meta('product:availability') ?? '') };
  }
  return null;
}

export async function observePage(s: SourceSession, url: string): Promise<(Observation & { blocked?: boolean; error?: string }) | null> {
  const r = await s.get(url);
  const base = { source: retailerFromUrl(url), url, method: 'product_page_jsonld', observed_at: new Date().toISOString() };
  if (!r.ok) return { ...base, title: '', price: NaN, available: false, blocked: r.blocked, error: r.error };
  const info = parseProductPage(r.text);
  if (!info) return { ...base, title: '', price: NaN, available: false, error: 'no structured product data' };
  return { ...base, url: r.url || url, ...info };
}

/* ---------- Sitemap discovery (candidate product URLs for products without any) ---------- */

export const SITEMAPS: { source: string; url: string; keep: (u: string) => string | null }[] = [
  { source: 'B.TECH', url: 'https://btech.com/sitemap.xml', keep: (u) => (u.includes('/ar/p/') ? u.replace('/ar/p/', '/en/p/') : null) },
  { source: '2B Egypt', url: 'https://2b.com.eg/en_sitemap-1-1.xml', keep: (u) => (u.includes('/en/') && u.endsWith('.html') ? u : null) },
  { source: 'Cairo Sales', url: 'https://cairosales.com/sitemap-with-images.xml', keep: (u) => (u.includes('/en/') && u.endsWith('.html') ? u : null) },
  { source: 'Sharaf DG', url: 'https://egypt.sharafdg.com/egypt-sitemap.xml', keep: (u) => (u.includes('/product/') ? u : null) },
  { source: 'Raneen', url: 'https://www.raneen.com/sitemap/sitemap_en.xml', keep: (u) => (/\/en\/[^/]+$/.test(u) ? u : null) },
  { source: 'ELARABY', url: 'https://www.elarabygroup.com/sitemap.xml', keep: (u) => (/\/(ar|en)\/[^/]+$/.test(u) ? u : null) },
  { source: 'Raya Shop', url: 'https://www.rayashop.com/sitemap.xml', keep: (u) => (u.includes('/en/') ? u : null) },
];

/** Sitemap URLs, following one level of <sitemapindex> (child sitemaps fetched in order, capped). */
async function sitemapUrls(s: SourceSession, url: string): Promise<{ ok: boolean; urls: string[]; error?: string }> {
  const r = await s.get(url, 'application/xml,text/xml', 60_000);
  if (!r.ok) return { ok: false, urls: [], error: r.error };
  const locs = (r.text.match(/<loc>[^<]+/g) || []).map((l) => l.slice(5).trim());
  if (!/<sitemapindex/i.test(r.text)) return { ok: true, urls: locs };
  const urls: string[] = [];
  for (const child of locs.slice(0, 12)) {
    const c = await s.get(child, 'application/xml,text/xml', 60_000);
    if (c.ok) urls.push(...(c.text.match(/<loc>[^<]+/g) || []).map((l) => l.slice(5).trim()));
  }
  return { ok: true, urls };
}

export async function discoverFromSitemaps(s: SourceSession, products: { id: string; brand: string; model: string }[], log: (m: string) => void) {
  const found: { product_id: string; url: string; source: string }[] = [];
  for (const sm of SITEMAPS) {
    const sm0 = await sitemapUrls(s, sm.url);
    if (!sm0.ok) { log(`${sm.source} sitemap: ${sm0.error}`); continue; }
    const urls = sm0.urls.map((u) => sm.keep(u)).filter((u): u is string => !!u);
    for (const p of products) {
      const brand = p.brand.toLowerCase().replace(/[^a-z]/g, '');
      for (const u of urls) {
        const slug = decodeURIComponent(u.replace(/\/+$/, '').split('/').pop() ?? '');
        const brandInSlug = slug.toLowerCase().replace(/[^a-z]/g, '').includes(brand.slice(0, 5));
        // Long, distinctive model codes are accepted without the brand in the slug (some slugs are Arabic).
        if (modelSpan(slug.replace(/\.html$/, '').replace(/[-_]/g, ' '), p.model) && (brandInSlug || p.model.replace(/[^a-z0-9]/gi, '').length >= 6)) {
          found.push({ product_id: p.id, url: u, source: sm.source });
        }
      }
    }
  }
  return found;
}
