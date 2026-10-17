import type { CafelaxCategorySlug, CafelaxProduct } from './types';

export function cafelaxCollectionUrl(slug: CafelaxCategorySlug): string {
  return `https://www.cafelax.com/collections/${slug}`;
}

export function cafelaxCategoryToStore(slug: CafelaxCategorySlug): { category: string; subcategory: string } {
  if (slug === 'coffee-capsules') return { category: 'Coffee', subcategory: 'Capsules' };
  if (slug === 'coffee-accessories') return { category: 'Coffee', subcategory: 'Coffee Accessories' };
  return { category: 'Coffee', subcategory: 'Espresso Coffee' };
}

export function normalizeCafelaxName(title: string): string {
  return title.replace(/\s+/g, ' ').trim();
}

export function neutralDescription(product: CafelaxProduct): string {
  const kind = (product.product_type || '').trim();
  const parts = [kind || 'Coffee product', 'suitable for daily home use'];
  return `${parts.join(', ')}.`;
}

export function parsePrice(product: CafelaxProduct): { price: number | null; marketPrice: number | null; sku: string | null } {
  const v = product.variants?.[0];
  const price = v?.price ? Number(v.price) : null;
  const market = v?.compare_at_price ? Number(v.compare_at_price) : null;
  return {
    price: Number.isFinite(price ?? NaN) ? price : null,
    marketPrice: Number.isFinite(market ?? NaN) ? market : null,
    sku: v?.sku || null,
  };
}
