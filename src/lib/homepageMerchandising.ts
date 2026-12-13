import { validCompareAt } from '@/lib/pricing';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Product } from '@/types';
import { CANONICAL_PARENTS, classifyProductToTaxonomy } from '@/lib/catalog/canonicalTaxonomy';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { productMatchesCanonicalParent } from '@/lib/catalog/retailBrowsing';
import { normalizeProduct } from '@/lib/storefront';
import { sanitizeProductForPublic } from '@/lib/productSanitize';

type DbRow = Record<string, unknown>;

/** Slim columns — no descriptions/specs for homepage */
export const HOMEPAGE_PRODUCT_SELECT =
  [
    'id',
    'name',
    'name_en',
    'name_ar',
    'category',
    'category_ar',
    'category_slug',
    'price',
    'price_egp',
    'market_price',
    'brand',
    'image',
    'image_url',
    'gallery_images',
    'is_active',
    'client_approved',
    'stock',
    'stock_count',
    'has_variants',
    'subcategory',
    'category_parent',
    'images',
    'created_at',
    'is_featured',
    'is_on_sale',
    'old_price_egp',
    'needs_price',
    'price_strategy',
  ].join(',');

/** Same payload as homepage rail cards — includes `product_images` for resolver priority */
export const PRODUCTS_GRID_SELECT = `${HOMEPAGE_PRODUCT_SELECT},product_images(image_url,sort_order)`;

/**
 * Homepage merchandising-only payload: merges a global slice + per–category_parent slices
 * so rails stay representative without pulling the entire active catalog client-side.
 */
export async function fetchHomepageMerchandisingProducts(client: SupabaseClient): Promise<{
  rows: DbRow[];
  errorMessage: string | null;
}> {
  const picks = async (selectCols: string): Promise<{ rows: DbRow[]; errorMessage: string | null }> => {
    const globalQ = await client
      .from('products')
      .select(selectCols)
      .eq('is_active', true)
      .eq('client_approved', true)
      .or('price.gt.0,price_egp.gt.0')
      .not('image', 'is', null)
      .order('id')
      .limit(50);
    if (globalQ.error) return { rows: [], errorMessage: globalQ.error.message ?? 'Query failed' };

    const parentQueries = await Promise.all(
      CANONICAL_PARENTS.map((parent) =>
        client
          .from('products')
          .select(selectCols)
          .eq('is_active', true)
          .eq('client_approved', true)
          .or('price.gt.0,price_egp.gt.0')
          .not('image', 'is', null)
          .eq('category_parent', parent)
          .order('id')
          .limit(50),
      ),
    );
    const bad = parentQueries.find((q) => q.error);
    if (bad?.error) return { rows: [], errorMessage: bad.error.message ?? 'Query failed' };

    const byId = new Map<string, DbRow>();
    const globalRows = Array.isArray(globalQ.data)
      ? (globalQ.data as unknown as DbRow[])
      : [];
    for (const row of globalRows) {
      const id = String(row.id ?? '');
      if (id && !byId.has(id)) byId.set(id, row);
    }
    for (const q of parentQueries) {
      const rows = Array.isArray(q.data) ? (q.data as unknown as DbRow[]) : [];
      for (const row of rows) {
        const id = String(row.id ?? '');
        if (id && !byId.has(id)) byId.set(id, row);
      }
    }
    return { rows: Array.from(byId.values()), errorMessage: null };
  };

  let { rows, errorMessage } = await picks(HOMEPAGE_PRODUCT_SELECT);
  if (errorMessage) {
    const fb = await picks(HOMEPAGE_PRODUCT_FALLBACK_SELECT);
    rows = fb.rows;
    errorMessage = fb.errorMessage;
  }
  return { rows, errorMessage: errorMessage ?? null };
}

export function normalizeProductRows(rows: DbRow[]): Product[] {
  return rows.map((row) => sanitizeProductForPublic(normalizeProduct(row)));
}

/** Narrower select if primary column set fails migration drift */
export const HOMEPAGE_PRODUCT_FALLBACK_SELECT = [
  'id',
  'name',
  'name_en',
  'name_ar',
  'category',
  'category_slug',
  'price',
  'price_egp',
  'market_price',
  'old_price_egp',
  'brand',
  'image',
  'image_url',
  'is_active',
  'client_approved',
  'stock',
  'stock_count',
  'has_variants',
  'subcategory',
  'category_parent',
  'images',
  'created_at',
].join(',');

export interface ConversionMerchSection {
  key: string;
  titleEn: string;
  titleAr: string;
  href: string;
  products: Product[];
}

export type UiProductShape = {
  id: string;
  name: string;
  price: number;
  image: string;
  categoryParent: string;
  category: string;
  subcategory: string;
  brand: string;
  stock: number;
  marketPrice: number;
  isActive: boolean;
};

type RawRow = Record<string, unknown>;

function readString(row: RawRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function readNumber(row: RawRow, ...keys: string[]): number {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function readBoolean(row: RawRow, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value > 0;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
      if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
    }
  }
  return false;
}

export function normalizeUiProductShapeFromRow(row: RawRow): UiProductShape {
  const id = readString(row, 'id');
  const name = readString(row, 'name', 'name_en');
  const price = readNumber(row, 'price', 'price_egp');
  const image = readString(row, 'image', 'image_url', 'imageUrl');
  const categoryParent = readString(row, 'category_parent', 'categoryParent');
  const category = readString(row, 'category');
  const subcategory = readString(row, 'subcategory');
  const brand = readString(row, 'brand');
  const stock = readNumber(row, 'stock', 'stock_count', 'stockCount');
  const marketPrice = validCompareAt(price, readNumber(row, 'old_price_egp', 'old_price', 'oldPrice')) ?? 0;
  const isActive = ('is_active' in row || 'isActive' in row) ? readBoolean(row, 'is_active', 'isActive') : true;
  return { id, name, price, image, categoryParent, category, subcategory, brand, stock, marketPrice, isActive };
}

export function normalizeUiProductShapeFromProduct(product: Product): UiProductShape {
  const row: RawRow = {
    id: product.id,
    name: product.name,
    price: product.price,
    image: product.imageUrl ?? '',
    category_parent: product.categoryParent ?? '',
    category: product.category,
    subcategory: product.subcategory ?? '',
    brand: product.brand,
    stock: product.stockCount,
    old_price_egp: product.oldPrice ?? 0,
    is_active: product.visible ?? true,
  };
  const base = normalizeUiProductShapeFromRow(row);
  if (base.categoryParent) return base;
  const fallback = classifyProductToTaxonomy({
    name: product.name,
    name_en: product.name_en,
    category: product.category,
    subcategory: product.subcategory,
    categoryParent: product.categoryParent,
    brand: product.brand,
    model: product.model,
    description: product.description,
  });
  return { ...base, categoryParent: fallback.parent, category: base.category || fallback.child };
}

export function smartSortProducts(a: Product, b: Product): number {
  const am = normalizeUiProductShapeFromProduct(a);
  const bm = normalizeUiProductShapeFromProduct(b);
  const aHasImage = am.image ? 1 : 0;
  const bHasImage = bm.image ? 1 : 0;
  if (bHasImage !== aHasImage) return bHasImage - aHasImage;
  const aInStock = am.stock > 0 ? 1 : 0;
  const bInStock = bm.stock > 0 ? 1 : 0;
  if (bInStock !== aInStock) return bInStock - aInStock;
  const aDeal = am.marketPrice > am.price && am.price > 0 ? 1 : 0;
  const bDeal = bm.marketPrice > bm.price && bm.price > 0 ? 1 : 0;
  if (bDeal !== aDeal) return bDeal - aDeal;
  const aCoffee = am.categoryParent === 'Coffee';
  const bCoffee = bm.categoryParent === 'Coffee';
  if (aCoffee !== bCoffee) return aCoffee ? 1 : -1;
  if (aCoffee && bCoffee) {
    if (a.price !== b.price) return a.price - b.price;
  } else if (a.price !== b.price) {
    return b.price - a.price;
  }
  const aNameLen = a.name.trim().length;
  const bNameLen = b.name.trim().length;
  const aGoodLen = aNameLen >= 8 ? 1 : 0;
  const bGoodLen = bNameLen >= 8 ? 1 : 0;
  if (bGoodLen !== aGoodLen) return bGoodLen - aGoodLen;
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return a.id.localeCompare(b.id);
}

function eligibleForHomeMerch(p: Product): boolean {
  if (p.visible === false) return false;
  if (!String(p.imageUrl ?? '').trim()) return false;
  const price = p.priceEGP ?? p.price;
  if (!Number.isFinite(price) || price <= 0) return false;
  /** Allow null stock; block known zero counts */
  if (p.stockCount !== undefined && p.stockCount !== null) {
    const n = Number(p.stockCount);
    if (Number.isFinite(n) && n <= 0) return false;
  }
  return true;
}

function sortRecency(a: Product, b: Product) {
  return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
}

function discountPercent(p: Product): number {
  return p.discountPercent ?? 0;
}

/**
 * Homepage rails built only from products that exist, so the page never advertises a department with no
 * stock and needs no code change when a new department is added:
 *  - "Featured": products the owner pinned to the homepage (`featuredHomepage`).
 *  - "Best value": products priced below their recorded reference price.
 *  - one rail per department that has eligible products, in `RETAIL_DEPARTMENTS` order.
 * Later rails prefer products not already shown, falling back to repeats only when a department is small.
 */
export function buildConversionHomeSections(
  catalog: Product[],
  opts?: { maxPer?: number; maxRails?: number },
): ConversionMerchSection[] {
  const maxPer = opts?.maxPer ?? 10;
  const maxRails = opts?.maxRails ?? 6;
  const pool = catalog.filter(eligibleForHomeMerch);
  const sections: ConversionMerchSection[] = [];
  const shown = new Set<string>();
  const take = (list: Product[]) => {
    const picked = list.slice(0, maxPer);
    picked.forEach((p) => shown.add(p.id));
    return picked;
  };

  const pinned = pool.filter((p) => p.featuredHomepage).sort(smartSortProducts);
  if (pinned.length >= 2) {
    sections.push({ key: 'featured', titleEn: 'Featured', titleAr: 'منتجات مختارة', href: '/products', products: take(pinned) });
  }

  const deals = pool
    .filter((p) => discountPercent(p) > 0)
    .sort((a, b) => discountPercent(b) - discountPercent(a) || sortRecency(a, b));
  if (deals.length >= 2) {
    sections.push({ key: 'best-value', titleEn: 'Best value', titleAr: 'أفضل قيمة', href: '/offers', products: take(deals) });
  }

  for (const dept of RETAIL_DEPARTMENTS) {
    if (sections.length >= maxRails) break;
    const inDept = pool.filter((p) => productMatchesCanonicalParent(p, dept.slug)).sort(smartSortProducts);
    if (inDept.length === 0) continue;
    const fresh = inDept.filter((p) => !shown.has(p.id));
    const list = fresh.length >= Math.min(4, inDept.length) ? fresh : inDept;
    sections.push({ key: dept.slug, titleEn: dept.en, titleAr: dept.ar, href: `/products?category=${dept.slug}`, products: take(list) });
  }

  return sections.slice(0, maxRails);
}
