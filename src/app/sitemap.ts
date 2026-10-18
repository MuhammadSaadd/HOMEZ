import type { MetadataRoute } from 'next';

import { SITE_URL as BASE_URL } from '@/lib/brand';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE_URL}/products`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/categories`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE_URL}/contact`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/terms`, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${BASE_URL}/privacy-policy`, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${BASE_URL}/return-policy`, changeFrequency: 'yearly', priority: 0.4 },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnon) return staticRoutes;

  try {
    const catEndpoint = new URL('/rest/v1/categories', supabaseUrl);
    catEndpoint.searchParams.set('select', 'slug,updated_at');
    catEndpoint.searchParams.set('is_active', 'eq.true');

    let categoryUrls: MetadataRoute.Sitemap = [];
    try {
      const catRes = await fetch(catEndpoint.toString(), {
        headers: {
          apikey: supabaseAnon,
          Authorization: `Bearer ${supabaseAnon}`,
        },
        next: { revalidate: 3600 },
      });
      if (catRes.ok) {
        const catRows = (await catRes.json()) as Array<{ slug?: string; updated_at?: string }>;
        categoryUrls = catRows
          .filter((r) => typeof r.slug === 'string' && r.slug.trim())
          .map((row) => ({
            url: `${BASE_URL}/products?category=${encodeURIComponent(String(row.slug))}`,
            lastModified: row.updated_at ? new Date(row.updated_at) : undefined,
            changeFrequency: 'weekly',
            priority: 0.65,
          }));
      }
    } catch {
      categoryUrls = [];
    }

    const endpoint = new URL('/rest/v1/products', supabaseUrl);
    endpoint.searchParams.set('select', 'id,updated_at');
    endpoint.searchParams.set('is_active', 'eq.true');
    endpoint.searchParams.set('client_approved', 'eq.true');
    endpoint.searchParams.set('price', 'not.is.null');
    endpoint.searchParams.set('image', 'not.is.null');
    const response = await fetch(endpoint.toString(), {
      headers: {
        apikey: supabaseAnon,
        Authorization: `Bearer ${supabaseAnon}`,
      },
      next: { revalidate: 300 },
    });
    if (!response.ok) return staticRoutes;
    const rows = (await response.json()) as Array<{ id?: string; updated_at?: string }>;
    const productRoutes: MetadataRoute.Sitemap = rows
      .filter((row) => typeof row.id === 'string' && row.id.trim())
      .map((row) => ({
        url: `${BASE_URL}/products/${row.id}`,
        lastModified: row.updated_at ? new Date(row.updated_at) : undefined,
        changeFrequency: 'weekly',
        priority: 0.7,
      }));
    return [...staticRoutes, ...categoryUrls, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
