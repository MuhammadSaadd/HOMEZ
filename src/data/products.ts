'use client';

import { useCallback, useEffect, useState } from 'react';
import { Product } from '@/types';
import { supabase } from '@/lib/supabase';
import { publicBrandLabel } from '@/lib/brandDisplay';
import { PDP_PUBLIC_PRODUCT_SELECT } from '@/lib/publicCatalogSelect';

type ProductRecord = Record<string, unknown>;

const DEFAULT_ICON = 'small-appliance';
const DEFAULT_GRADIENT = 'from-gray-100 to-gray-200';
const DEFAULT_DELIVERY = 'Alexandria 1-3 business days, other governorates 3-7 business days';
const DEFAULT_WARRANTY = 'Official local warranty according to brand policy';

let activeProductsCache: Product[] | null = null;
let activeProductsPromise: Promise<Product[]> | null = null;

function asString(record: ProductRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function asNumber(record: ProductRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

function asBoolean(record: ProductRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value > 0;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['true', '1', 'yes'].includes(normalized)) return true;
      if (['false', '0', 'no'].includes(normalized)) return false;
    }
  }
  return false;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseSpecs(value: unknown): Record<string, string> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [key, String(entryValue)]),
    );
  }

  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.fromEntries(
          Object.entries(parsed).map(([key, entryValue]) => [key, String(entryValue)]),
        );
      }
    } catch {
      return { Details: value };
    }
  }

  return {};
}

export function normalizeProduct(row: ProductRecord): Product {
  const id = asString(row, 'id') || crypto.randomUUID();
  const nameEn = asString(row, 'name_en', 'name', 'title_en', 'title');
  const nameAr = asString(row, 'name_ar', 'nameAr', 'title_ar', 'titleAr') || nameEn;
  const category = asString(row, 'category_en', 'category', 'department_en', 'department');
  const categoryAr = asString(row, 'category_ar', 'categoryAr', 'department_ar', 'departmentAr') || category;
  const categorySlug = asString(row, 'category_slug', 'categorySlug', 'slug_category') || slugify(category);
  const price = asNumber(row, 'price_egp', 'priceEGP', 'price');
  const oldPrice = asNumber(row, 'old_price_egp', 'oldPriceEGP', 'oldPrice', 'old_price') || price;
  const stockCount = asNumber(row, 'stock_count', 'stockCount', 'stock');
  const reviewsCount = asNumber(row, 'reviews_count', 'reviewsCount', 'reviews', 'reviewCount');
  const rating = asNumber(row, 'rating') || 0;
  const specs = parseSpecs(row.specs);
  const descriptionEn = asString(row, 'description_en', 'description', 'details_en', 'details');
  const descriptionAr = asString(row, 'description_ar', 'descriptionAr', 'details_ar', 'detailsAr') || descriptionEn;
  const warrantyText = asString(row, 'warranty_text', 'warrantyText', 'warranty') || DEFAULT_WARRANTY;
  const deliveryText = asString(row, 'delivery_text', 'deliveryText', 'delivery') || DEFAULT_DELIVERY;
  const brand = publicBrandLabel(asString(row, 'brand'));
  const imageUrl = asString(row, 'image_url', 'imageUrl', 'image');
  const imagePlaceholderType = asString(row, 'image_placeholder_type', 'imagePlaceholderType', 'icon') || DEFAULT_ICON;
  const createdAt = asString(row, 'created_at', 'createdAt');
  const isActive = !('is_active' in row) || asBoolean(row, 'is_active', 'visible');
  const explicitInStock = asBoolean(row, 'in_stock', 'inStock');
  const inStock = stockCount > 0 || explicitInStock;
  const discountPercent = asNumber(row, 'discount_percent', 'discountPercent', 'discount')
    || (oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0);
  const shortDescription = asString(row, 'short_description_en', 'shortDescription', 'tagline_en', 'tagline')
    || descriptionEn;
  const shortDescriptionAr = asString(row, 'short_description_ar', 'shortDescriptionAr', 'tagline_ar', 'taglineAr')
    || descriptionAr;
  const isBestSeller = 'is_best_seller' in row || 'isBestSeller' in row
    ? asBoolean(row, 'is_best_seller', 'isBestSeller')
    : reviewsCount >= 80 || rating >= 4.6;
  const isFeatured = 'is_featured' in row || 'isFeatured' in row
    ? asBoolean(row, 'is_featured', 'isFeatured')
    : rating >= 4.5 || reviewsCount >= 120;
  const isOnSale = 'is_on_sale' in row || 'isOnSale' in row
    ? asBoolean(row, 'is_on_sale', 'isOnSale')
    : oldPrice > price;
  const featuredHomepage = ('is_featured' in row || 'isFeatured' in row || 'featured_homepage' in row || 'featuredHomepage' in row)
    ? asBoolean(row, 'is_featured', 'isFeatured', 'featured_homepage', 'featuredHomepage')
    : false;
  const offerEndDate = asString(row, 'offer_end_date', 'offerEndDate');
  const showUrgencyBadge = ('show_urgency_badge' in row || 'showUrgencyBadge' in row)
    ? asBoolean(row, 'show_urgency_badge', 'showUrgencyBadge')
    : false;

  return {
    id,
    name_en: nameEn,
    name_ar: nameAr,
    description_en: descriptionEn,
    description_ar: descriptionAr,
    priceEGP: price,
    oldPriceEGP: oldPrice,
    discountPercent,
    reviewsCount,
    specs,
    warrantyText,
    deliveryText,
    brand,
    imagePlaceholderType,
    imageUrl: imageUrl || undefined,
    visible: isActive,
    createdAt,
    name: nameEn,
    nameAr,
    price,
    oldPrice: oldPrice > 0 ? oldPrice : undefined,
    gradient: asString(row, 'gradient') || DEFAULT_GRADIENT,
    icon: imagePlaceholderType,
    category,
    categoryAr,
    categorySlug,
    shortDescription,
    shortDescriptionAr,
    description: descriptionEn,
    descriptionAr,
    inStock,
    stockCount,
    badge: discountPercent > 0 ? `${discountPercent}% OFF` : undefined,
    rating,
    reviewCount: reviewsCount,
    isBestSeller,
    isFeatured,
    isOnSale,
    hasVariants: asBoolean(row, 'has_variants', 'hasVariants'),
    featuredHomepage,
    offerEndDate: offerEndDate || undefined,
    showUrgencyBadge,
  };
}

function invalidateActiveProductsCache() {
  activeProductsCache = null;
  activeProductsPromise = null;
}

export async function fetchActiveProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select(PDP_PUBLIC_PRODUCT_SELECT)
    .eq('is_active', true)
    .eq('client_approved', true)
    .not('price', 'is', null)
    .not('image', 'is', null)
    .order('name')
    .limit(50);

  if (error) {
    console.error('Failed to load products from Supabase:', error.message);
    return [];
  }

  return (data ?? []).map((row) => normalizeProduct(row as unknown as ProductRecord));
}

export async function fetchAllProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select(PDP_PUBLIC_PRODUCT_SELECT)
    .eq('is_active', true)
    .eq('client_approved', true)
    .not('price', 'is', null)
    .not('image', 'is', null)
    .order('name')
    .limit(50);

  if (error) {
    console.error('Failed to load admin products from Supabase:', error.message);
    return [];
  }

  return (data ?? []).map((row) => normalizeProduct(row as unknown as ProductRecord));
}

export async function fetchProductById(id: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select(PDP_PUBLIC_PRODUCT_SELECT)
    .eq('id', id)
    .eq('is_active', true)
    .eq('client_approved', true)
    .not('price', 'is', null)
    .not('image', 'is', null)
    .maybeSingle();

  if (error) {
    console.error(`Failed to load product ${id} from Supabase:`, error.message);
    return null;
  }

  return data ? normalizeProduct(data as unknown as ProductRecord) : null;
}

export function useProducts() {
  const [products, setProducts] = useState<Product[]>(activeProductsCache ?? []);
  const [loading, setLoading] = useState(!activeProductsCache);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await fetchActiveProducts();
    activeProductsCache = next;
    setProducts(next);
    setLoading(false);
    return next;
  }, []);

  useEffect(() => {
    let active = true;

    if (activeProductsCache) {
      setProducts(activeProductsCache);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    if (!activeProductsPromise) {
      activeProductsPromise = fetchActiveProducts().then((rows) => {
        activeProductsCache = rows;
        return rows;
      }).finally(() => {
        activeProductsPromise = null;
      });
    }

    activeProductsPromise.then((rows) => {
      if (!active) return;
      setProducts(rows);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return { products, loading, refresh };
}

export function useProduct(id: string) {
  const [product, setProduct] = useState<Product | null>(() => activeProductsCache?.find((item) => item.id === id) ?? null);
  const [loading, setLoading] = useState(!product);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await fetchProductById(id);
    setProduct(next);
    setLoading(false);
    return next;
  }, [id]);

  useEffect(() => {
    let active = true;

    const cached = activeProductsCache?.find((item) => item.id === id);
    if (cached) {
      setProduct(cached);
      setLoading(false);
    }

    fetchProductById(id).then((next) => {
      if (!active) return;
      setProduct(next);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [id]);

  return { product, loading, refresh };
}

export function getBestSellers(products: Product[]) {
  return [...products]
    .filter((product) => product.isBestSeller)
    .sort((left, right) => right.reviewCount - left.reviewCount)
    .slice(0, 24);
}

export function getFeaturedProducts(products: Product[]) {
  return [...products]
    .filter((product) => product.isFeatured)
    .sort((left, right) => right.rating - left.rating)
    .slice(0, 24);
}

export function getOnSaleProducts(products: Product[]) {
  return [...products]
    .filter((product) => product.isOnSale)
    .sort((left, right) => right.discountPercent - left.discountPercent)
    .slice(0, 32);
}

/** Browser-side product mutations intentionally removed — admin uses service-role APIs only. */
