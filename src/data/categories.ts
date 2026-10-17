'use client';

import { useCallback, useEffect, useState } from 'react';
import { Category } from '@/types';
import { PUBLIC_CATEGORY_SELECT } from '@/lib/publicCatalogSelect';
import { supabase } from '@/lib/supabase';

type CategoryRecord = Record<string, unknown>;

const DEFAULT_ICON = 'small-appliance';
const DEFAULT_GRADIENT = 'from-gray-100 to-gray-200';

let activeCategoriesCache: Category[] | null = null;
let activeCategoriesPromise: Promise<Category[]> | null = null;

function asString(record: CategoryRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function asNumber(record: CategoryRecord, ...keys: string[]) {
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

function asBoolean(record: CategoryRecord, ...keys: string[]) {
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

export function normalizeCategory(row: CategoryRecord): Category {
  const name = asString(row, 'name_en', 'name', 'title_en', 'title');
  const nameAr = asString(row, 'name_ar', 'nameAr', 'title_ar', 'titleAr') || name;
  const description = asString(row, 'description_en', 'description', 'summary_en', 'summary');
  const descriptionAr = asString(row, 'description_ar', 'descriptionAr', 'summary_ar', 'summaryAr') || description;
  const slug = asString(row, 'slug', 'category_slug') || slugify(name || asString(row, 'id'));
  const isActive = !('is_active' in row) || asBoolean(row, 'is_active', 'isActive');

  return {
    id: asString(row, 'id') || slug || crypto.randomUUID(),
    name,
    nameAr,
    slug,
    description,
    descriptionAr,
    productCount: asNumber(row, 'product_count', 'productCount', 'products_count'),
    gradient: asString(row, 'gradient') || DEFAULT_GRADIENT,
    icon: asString(row, 'icon', 'icon_name') || DEFAULT_ICON,
    isActive,
  };
}

function invalidateActiveCategoriesCache() {
  activeCategoriesCache = null;
  activeCategoriesPromise = null;
}

export async function fetchActiveCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select(PUBLIC_CATEGORY_SELECT)
    .eq('is_active', true)
    .order('name');

  if (error) {
    console.error('Failed to load categories from Supabase:', error.message);
    return [];
  }

  return (data ?? []).map((row) => normalizeCategory(row as unknown as CategoryRecord));
}

export async function fetchAllCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select(PUBLIC_CATEGORY_SELECT)
    .order('name');

  if (error) {
    console.error('Failed to load admin categories from Supabase:', error.message);
    return [];
  }

  return (data ?? []).map((row) => normalizeCategory(row as unknown as CategoryRecord));
}

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>(activeCategoriesCache ?? []);
  const [loading, setLoading] = useState(!activeCategoriesCache);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await fetchActiveCategories();
    activeCategoriesCache = next;
    setCategories(next);
    setLoading(false);
    return next;
  }, []);

  useEffect(() => {
    let active = true;

    if (activeCategoriesCache) {
      setCategories(activeCategoriesCache);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    if (!activeCategoriesPromise) {
      activeCategoriesPromise = fetchActiveCategories().then((rows) => {
        activeCategoriesCache = rows;
        return rows;
      }).finally(() => {
        activeCategoriesPromise = null;
      });
    }

    activeCategoriesPromise.then((rows) => {
      if (!active) return;
      setCategories(rows);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return { categories, loading, refresh };
}

/** Browser-side category mutations intentionally removed — admin uses service-role APIs only. */

export function isCategoryVisible(record: CategoryRecord) {
  return !('is_active' in record) || asBoolean(record, 'is_active', 'isActive');
}
