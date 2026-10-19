/**
 * Pure filters shared by products listing page and storefront search API.
 */
import type { Product } from '@/types';
import { PARENT_SLUG_TO_LABEL } from '@/lib/catalog/canonicalTaxonomy';
import { productMatchesRetailShelf, RETAIL_CHILD_CHIPS } from '@/lib/catalog/retailBrowsing';
import { normalizeUiProductShapeFromProduct } from '@/lib/homepageMerchandising';
import { normalizeBrandFilterKey, publicBrandLabel } from '@/lib/brandDisplay';

export function matchesRetailParentShelf(product: Product, slug: string): boolean {
  if (slug === 'all') return true;
  if (slug === 'offers') return !!product.isOnSale;
  const parentLabel = PARENT_SLUG_TO_LABEL[slug as keyof typeof PARENT_SLUG_TO_LABEL] ?? '';
  if (!parentLabel) return false;
  const mapped = normalizeUiProductShapeFromProduct(product);
  if (mapped.categoryParent) return mapped.categoryParent === parentLabel;
  return productMatchesRetailShelf(product, slug, 'all');
}

export function matchesRetailChildShelf(product: Product, parentSlug: string, childSlug: string): boolean {
  if (!childSlug || childSlug === 'all') return matchesRetailParentShelf(product, parentSlug);
  const mapped = normalizeUiProductShapeFromProduct(product);
  const parentLabel = PARENT_SLUG_TO_LABEL[parentSlug as keyof typeof PARENT_SLUG_TO_LABEL] ?? '';
  const childLabel = RETAIL_CHILD_CHIPS[parentSlug]?.find((chip) => chip.slug === childSlug)?.labelEn ?? '';
  if (mapped.categoryParent && parentLabel && childLabel) {
    return mapped.categoryParent === parentLabel && (mapped.category === childLabel || mapped.subcategory === childLabel);
  }
  return productMatchesRetailShelf(product, parentSlug, childSlug);
}

export type SidebarFilters = {
  selectedCategory: string;
  childFilterSlug: string;
  brandNormKey: string;
  priceBand: 'all' | 'under-2000' | '2000-10000' | 'over-10000';
  stockOnly: boolean;
  offersOnly: boolean;
};

export function applySidebarProductFilters(product: Product, f: SidebarFilters): boolean {
  if (f.selectedCategory !== 'all') {
    if (f.selectedCategory === 'offers') {
      if (!product.isOnSale) return false;
    } else if (!matchesRetailParentShelf(product, f.selectedCategory)) {
      return false;
    }
  }
  if (
    f.childFilterSlug !== 'all'
    && f.selectedCategory !== 'all'
    && f.selectedCategory !== 'offers'
  ) {
    if (!matchesRetailChildShelf(product, f.selectedCategory, f.childFilterSlug)) return false;
  }
  if (f.offersOnly && !product.isOnSale) return false;
  if (f.stockOnly && !(product.inStock || (product.stockCount ?? 0) > 0)) return false;
  const pegp = product.priceEGP ?? product.price;
  if (f.priceBand !== 'all' && !(Number.isFinite(pegp) && pegp > 0)) return false; // unpriced products have no price band
  if (f.priceBand === 'under-2000') {
    if (!(Number.isFinite(pegp) && pegp < 2000)) return false;
  } else if (f.priceBand === '2000-10000') {
    if (!(Number.isFinite(pegp) && pegp >= 2000 && pegp <= 10000)) return false;
  } else if (f.priceBand === 'over-10000') {
    if (!(Number.isFinite(pegp) && pegp > 10000)) return false;
  }
  if (f.brandNormKey !== 'all') {
    const disp = publicBrandLabel(product.brand);
    if (!disp || normalizeBrandFilterKey(disp) !== f.brandNormKey) return false;
  }
  return true;
}
