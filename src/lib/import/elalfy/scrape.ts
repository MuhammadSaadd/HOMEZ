import * as cheerio from 'cheerio';
import type { ElalfyCategorySlug, ElalfyListingRow } from './types';
import { ELALFY_CATEGORY_URLS } from './types';
import { parseEgpPrice } from './normalize';

const UA = 'Mozilla/5.0 (compatible; IM-ZONE-catalog-audit/1.1; +https://imzoneonline.com/)';

export async function fetchHtml(
  url: string,
  opts?: { /** When falsey 404 bodies are returned as empty instead of throwing (for fragile shop paging). */
    treat404AsEmpty?: boolean },
): Promise<string> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 45_000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-EG,en;q=0.9,ar;q=0.8',
      },
      signal: ac.signal,
    });
    if (!res.ok) {
      if (opts?.treat404AsEmpty && res.status === 404) return '';
      throw new Error(`HTTP ${res.status} ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

function absoluteUrl(origin: string, href: string | undefined): string | null {
  if (!href?.trim()) return null;
  try {
    return new URL(href, origin).toString();
  } catch {
    return null;
  }
}

/** Parse WooCommerce-style shop markup (Elalfy) */
export function parseElalfyListingHtml(html: string, origin: string): ElalfyListingRow[] {
  const $ = cheerio.load(html);
  const roots = $('li.product, li.type-product').toArray();
  const rows: ElalfyListingRow[] = [];
  const seen = new Set<string>();

  for (const root of roots) {
    const $el = $(root);
    let linkHref =
      $el.find('a.woocommerce-LoopProduct-link').attr('href')
      || $el.find('a.woocommerce-loop-product__link').attr('href')
      || $el.find('a[class*="woocommerce-LoopProduct"]').attr('href')
      || $el.find('a[href*="/product/"]').first().attr('href');
    /* Last resort: first anchor with sizeable text */
    if (!linkHref) {
      $el.find('a[href]').each((_, el) => {
        const h = $(el).attr('href');
        if (h && /product/i.test(h)) linkHref = h;
      });
    }

    const productUrl = absoluteUrl(origin, linkHref);
    if (!productUrl || seen.has(productUrl)) continue;
    seen.add(productUrl);

    const title =
      $el.find('h2.woocommerce-loop-product__title').first().text().trim()
      || $el.find('.woocommerce-loop-product__title').first().text().trim()
      || $el.find('a.woocommerce-loop-product__title').first().text().trim()
      || $el.find('h2,h3').first().text().trim();

    const imgHref =
      $el.find('img').first().attr('data-src')
      || $el.find('img').first().attr('data-lazy-src')
      || $el.find('img').first().attr('src');
    const img = imgHref ? absoluteUrl(origin, imgHref) : null;

    const priceChunk = $el.find('.price').first().text() || '';
    const priceEgp = parseEgpPrice(priceChunk);

    rows.push({
      title,
      productUrl,
      imageUrl: img,
      priceText: priceChunk.trim() || null,
      priceEgp,
    });
  }

  return rows;
}

function categoryBaseUrl(cat: ElalfyCategorySlug, page: number): string {
  const base = ELALFY_CATEGORY_URLS[cat];
  const u = new URL(base);
  if (page <= 1) return u.toString();
  const origin = u.origin;
  const uPaged = new URL(`${origin}/shop/page/${page}/`);
  const catParam = u.searchParams.get('product_cat');
  if (catParam) uPaged.searchParams.set('product_cat', catParam);
  return uPaged.toString();
}

export async function scrapeElalfyCategory(
  cat: ElalfyCategorySlug,
  options?: { maxPages?: number; maxProducts?: number },
): Promise<{ pages: number; rows: ElalfyListingRow[]; urlsTried: string[] }> {
  const urlsTried: string[] = [];
  const merged: ElalfyListingRow[] = [];
  const seen = new Set<string>();
  const maxPages = options?.maxPages ?? 80;
  const maxProducts =
    typeof options?.maxProducts === 'number' && Number.isFinite(options!.maxProducts) && options!.maxProducts > 0
      ? Math.floor(options!.maxProducts!)
      : null;

  let prevMerged = 0;
  for (let page = 1; page <= maxPages; page += 1) {
    if (maxProducts != null && merged.length >= maxProducts) break;
    const url = categoryBaseUrl(cat, page);
    urlsTried.push(url);
    const html = await fetchHtml(url, { treat404AsEmpty: page > 1 });
    const origin = new URL(url).origin;
    let rows = parseElalfyListingHtml(html, origin);
    if (!rows.length) break;

    if (maxProducts != null && rows.length + merged.length > maxProducts) {
      rows = rows.slice(0, maxProducts - merged.length);
    }

    for (const r of rows) {
      if (seen.has(r.productUrl)) continue;
      seen.add(r.productUrl);
      merged.push(r);
    }

    /* Stop if pagination yielded no new URLs (duplicate / broken paging) */
    if (merged.length === prevMerged && page > 1) break;
    prevMerged = merged.length;
  }

  return { pages: urlsTried.length, rows: merged, urlsTried };
}

export function parseElalfyProductPageImages(html: string, origin: string): string[] {
  const $ = cheerio.load(html);
  const out: string[] = [];
  const push = (href: string | undefined) => {
    const abs = absoluteUrl(origin, href);

    if (
      abs && !out.includes(abs) && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(abs) && !/placeholder|spinner|lazy/i.test(abs)
    ) {
      out.push(abs);
    }
  };
  $('.woocommerce-product-gallery img, .woocommerce-product-gallery__image img, figure.woocommerce-product-gallery__wrapper img').each(
    (_, el) => {
      const $img = $(el);
      push($img.attr('data-large_image'));
      push($img.attr('data-src'));
      push($img.attr('data-zoom-image'));
      push($img.attr('src'));
    },
  );
  return out.slice(0, 18);
}
