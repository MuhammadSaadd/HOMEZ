'use client';

import { useEffect, useState } from 'react';
import { Category, Product } from '@/types';
import { PUBLIC_CATEGORY_SELECT } from '@/lib/publicCatalogSelect';
import { supabase } from '@/lib/supabase';
import { normalizeCategory, normalizeProduct } from '@/lib/storefrontNormalize';

export { normalizeCategory, normalizeProduct };
export type { CatalogRow } from '@/lib/storefrontNormalize';

type Row = Record<string, unknown>;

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

export function useActiveCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error } = await supabase
        .from('categories')
        .select(PUBLIC_CATEGORY_SELECT)
        .eq('is_active', true);

      if (!active) return;

      if (error) {
        if (process.env.NODE_ENV !== 'production') {
          console.error('Failed to load categories:', error.message);
        }
        setCategories([]);
        setLoading(false);
        return;
      }

      setCategories((data ?? []).map((row) => normalizeCategory(row as unknown as Row)));
      setLoading(false);
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  return { categories, loading };
}
