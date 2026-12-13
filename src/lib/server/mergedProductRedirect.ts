import 'server-only';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where an old per-color product URL should now go, after that product was merged into another product as a
 * color: `/products/<target>?variant=<color id>`, or null when the product was not merged. Uses the service key
 * because merged products are soft-deleted (hidden from the public role) and the merge pointers are server-only.
 */
export async function mergedProductRedirectPath(segment: string): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key || !segment || segment.length > 200) return null;

  const get = async (query: string) => {
    const res = await fetch(`${url}/rest/v1/products?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 300 },
    });
    return res.ok ? ((await res.json()) as Record<string, string | null>[]) : [];
  };

  try {
    const by = UUID_RE.test(segment) ? 'id' : 'slug';
    const [merged] = await get(
      `select=merged_into_product_id,merged_into_variant_id&${by}=eq.${encodeURIComponent(segment)}`
      + '&deleted_at=not.is.null&merged_into_product_id=not.is.null&limit=1',
    );
    const targetId = merged?.merged_into_product_id;
    if (!targetId || !UUID_RE.test(targetId)) return null;
    const [target] = await get(`select=id,slug&id=eq.${targetId}&deleted_at=is.null&limit=1`);
    if (!target) return null;
    const path = `/products/${encodeURIComponent(target.slug || targetId)}`;
    const variant = merged.merged_into_variant_id;
    return variant && UUID_RE.test(variant) ? `${path}?variant=${variant}` : path;
  } catch {
    return null;
  }
}
