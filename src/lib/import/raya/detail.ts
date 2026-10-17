import { pickCleanedRayaCategory, type RayaCategoryNode, resolveGalleryFileUrl } from './normalize';

const RAYA_GQL = 'https://api-rayashop.global.ssl.fastly.net/graphql';

export interface RayaProductDetail {
  ok: true;
  urlKey: string;
  originalTitle: string;
  sku: string;
  descriptionHtml: string | null;
  shortDescriptionHtml: string | null;
  /** Parsed `<li>` label/value pairs from description HTML (best-effort). */
  specsFlat: Record<string, string>;
  brand: string | null;
  model: string | null;
  /** Best single product category after removing promos / brand-only Raya nodes. */
  cleanedCategory: string;
  priceFinal: number | null;
  /** Old / regular price when higher than final (EGP). */
  priceRegular: number | null;
  primaryImageUrl: string | null;
  galleryAbsoluteUrls: string[];
}

export type RayaProductDetailResult =
  | RayaProductDetail
  | { ok: false; reason: string };

const DETAIL_QUERY = `
query RayaProductDetail($urlKey: String!) {
  product(url_key: $urlKey) {
    name
    sku
    url_key
    description { html }
    short_description { html }
    price_range {
      minimum_price {
        final_price { value }
        regular_price { value }
      }
    }
    image { url }
    media_gallery_entries { file position disabled }
    categories { name url_path level }
  }
}`;

type GqlDetailData = {
  product: {
    name: string;
    sku: string;
    url_key: string;
    description: { html: string } | null;
    short_description: { html: string } | null;
    price_range: {
      minimum_price?: {
        final_price?: { value?: number | null } | null;
        regular_price?: { value?: number | null } | null;
      } | null;
    } | null;
    image: { url: string } | null;
    media_gallery_entries: { file: string; position?: number | null; disabled?: boolean | null }[] | null;
    categories: { name: string; url_path?: string | null; level?: number | null }[] | null;
  } | null;
};

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse Raya `<ul><li>Label: Value</li>` blocks into a flat map (first occurrence wins). */
export function parseRayaDescriptionSpecs(html: string | null | undefined): Record<string, string> {
  if (!html?.trim()) return {};
  const out: Record<string, string> = {};
  const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = liRe.exec(html)) !== null) {
    const raw = stripTags(m[1] ?? '');
    const colon = raw.indexOf(':');
    if (colon <= 0) continue;
    const label = raw.slice(0, colon).trim().replace(/^[-•\s]+/, '');
    const value = raw.slice(colon + 1).trim().replace(/^[-•\s]+/, '');
    if (!label || !value) continue;
    const key = label.replace(/\s+/g, ' ');
    if (!(key in out)) out[key] = value.replace(/\s+/g, ' ');
  }
  return out;
}

function pickBrandModel(specs: Record<string, string>): { brand: string | null; model: string | null } {
  const brand =
    specs['Brand'] ||
    specs['brand'] ||
    specs['Manufacturer'] ||
    null;
  const model =
    specs['Model Number'] ||
    specs['Model Name'] ||
    specs['Model'] ||
    specs['model'] ||
    null;
  return {
    brand: brand?.trim() || null,
    model: model?.trim() || null,
  };
}

function sortGalleryEntries(
  entries: { file: string; position?: number | null; disabled?: boolean | null }[],
  primaryUrl: string | null,
): string[] {
  const sorted = [...entries].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const urls: string[] = [];
  for (const e of sorted) {
    if (e.disabled) continue;
    const abs = resolveGalleryFileUrl(primaryUrl, e.file);
    if (abs && !urls.includes(abs)) urls.push(abs);
  }
  return urls;
}

async function gqlFetch<T>(body: object, timeoutMs: number): Promise<T> {
  const res = await fetch(RAYA_GQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json()) as { errors?: { message?: string }[]; data?: T };
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join('; ') || 'GraphQL errors');
  }
  if (!json.data) throw new Error('Empty GraphQL data');
  return json.data;
}

const DETAIL_TIMEOUT_MS = 20_000;
const DETAIL_RETRIES = 2;

export async function fetchRayaProductDetail(
  urlKey: string,
  fallbackParentCategory: string,
): Promise<RayaProductDetailResult> {
  let lastErr = '';
  for (let attempt = 0; attempt <= DETAIL_RETRIES; attempt += 1) {
    try {
      const data = await gqlFetch<GqlDetailData>(
        { query: DETAIL_QUERY, variables: { urlKey } },
        DETAIL_TIMEOUT_MS,
      );
      const p = data.product;
      if (!p) return { ok: false, reason: 'product_null' };

      const descriptionHtml = p.description?.html?.trim() || null;
      const specsFlat = parseRayaDescriptionSpecs(descriptionHtml);
      const { brand, model } = pickBrandModel(specsFlat);

      const finalVal = p.price_range?.minimum_price?.final_price?.value;
      const regVal = p.price_range?.minimum_price?.regular_price?.value;
      const priceFinal =
        typeof finalVal === 'number' && Number.isFinite(finalVal)
          ? Math.round(finalVal * 100) / 100
          : null;
      let priceRegular =
        typeof regVal === 'number' && Number.isFinite(regVal)
          ? Math.round(regVal * 100) / 100
          : null;
      if (priceFinal != null && priceRegular != null && priceRegular <= priceFinal) priceRegular = null;

      const primaryImageUrl = p.image?.url?.trim() || null;
      const entries = p.media_gallery_entries ?? [];
      const galleryAbsoluteUrls = sortGalleryEntries(entries, primaryImageUrl);

      const cats = p.categories ?? [];
      const nodes: RayaCategoryNode[] = cats.map((c) => ({
        name: c.name,
        level: c.level,
        url_path: c.url_path,
      }));
      const cleanedCategory = pickCleanedRayaCategory(nodes, brand, fallbackParentCategory);

      return {
        ok: true,
        urlKey: p.url_key?.trim() ?? urlKey,
        originalTitle: p.name?.trim() ?? '',
        sku: p.sku?.trim() ?? '',
        descriptionHtml,
        shortDescriptionHtml: p.short_description?.html?.trim() || null,
        specsFlat,
        brand,
        model,
        cleanedCategory,
        priceFinal,
        priceRegular,
        primaryImageUrl,
        galleryAbsoluteUrls,
      };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
      if (attempt < DETAIL_RETRIES) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return { ok: false, reason: lastErr || 'detail_failed' };
}
