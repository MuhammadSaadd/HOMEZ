/** Server-only-ish Supabase REST fetch for PDP SEO (no specs/source fields). */

import { BRAND_NAME, BRAND_SOCIAL_IMAGE, SITE_URL as BASE_URL } from '@/lib/brand';

export type ProductMetaRow = {
  id?: string;
  name?: string | null;
  name_en?: string | null;
  name_ar?: string | null;
  brand?: string | null;
  category?: string | null;
  description?: string | null;
  description_en?: string | null;
  description_ar?: string | null;
  short_description_en?: string | null;
  short_description_ar?: string | null;
  image_url?: string | null;
  image?: string | null;
  price_egp?: number | null;
  price?: number | null;
  is_active?: boolean | null;
  client_approved?: boolean | null;
};

function stripNoise(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/[<>"']/g, ' ').trim();
}

/** Trim to a Google-friendly snippet (120–160 chars). */
export function buildProductDescription(row: ProductMetaRow): string {
  const brand = stripNoise(String(row.brand ?? '').trim()) || '';
  const category = stripNoise(String(row.category ?? '').trim()) || 'appliance';
  const nameEn = stripNoise(String(row.name_en ?? row.name ?? 'Product'));
  const fromShort = stripNoise(String(row.short_description_en ?? row.short_description_ar ?? '').trim());
  const fromDesc = stripNoise(String(row.description_en ?? row.description_ar ?? row.description ?? '').trim());
  let body = fromShort.length >= 80 ? fromShort : fromShort || fromDesc;
  if (!body.length) {
    body = `Buy ${brand ? `${brand} ` : ''}${nameEn || category} in Egypt with clear EGP pricing.`;
  }
  const cod = ` Cash on delivery (COD). ${brand ? `Brand: ${brand}.` : ''} Shop at ${BRAND_NAME}.`;
  const candidate = `${body} ${cod}`.replace(/\s+/g, ' ').trim();
  if (candidate.length <= 160) return candidate;
  return `${candidate.slice(0, 156).replace(/\s+\S*$/, '').trim()}…`;
}

export function absoluteImage(url: string | undefined | null): string {
  const u = (url ?? '').trim();
  if (!u) return `${BASE_URL}${BRAND_SOCIAL_IMAGE.url}`;
  if (u.startsWith('http://') || u.startsWith('https://')) return u;
  return `${BASE_URL}${u.startsWith('/') ? u : `/${u}`}`;
}

export async function fetchProductMetaForSeo(id: string): Promise<ProductMetaRow | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnon) return null;

  const endpoint = new URL('/rest/v1/products', supabaseUrl);
  endpoint.searchParams.set(
    'select',
    'id,name,name_en,name_ar,brand,category,description,description_en,description_ar,short_description_en,short_description_ar,image_url,image,price_egp,price,is_active,client_approved',
  );
  endpoint.searchParams.set('id', `eq.${id}`);
  endpoint.searchParams.set('is_active', 'eq.true');
  endpoint.searchParams.set('client_approved', 'eq.true');
  endpoint.searchParams.set('price', 'not.is.null');
  endpoint.searchParams.set('image', 'not.is.null');
  endpoint.searchParams.set('limit', '1');

  try {
    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: supabaseAnon,
        Authorization: `Bearer ${supabaseAnon}`,
      },
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as ProductMetaRow[];
    const row = rows?.[0];
    if (!row || row.is_active === false || row.client_approved !== true) return null;
    return row;
  } catch {
    return null;
  }
}

export function buildProductTitle(row: ProductMetaRow): string {
  const name = stripNoise(String(row.name_en ?? row.name ?? 'Product'));
  return `${name} | ${BRAND_NAME}`;
}

export { BASE_URL };
