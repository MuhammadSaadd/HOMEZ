import type { Category } from '@/types';
import { RETAIL_DEPARTMENTS } from './retailNav';

export type RetailDepartmentAuthority = (typeof RETAIL_DEPARTMENTS)[number];

export function resolveRetailDepartment(
  selectedCategorySlug: string,
  categories: Category[],
  subMap: Map<string, Category[]>,
): RetailDepartmentAuthority | null {
  const direct = RETAIL_DEPARTMENTS.find((d) => d.slug === selectedCategorySlug);
  if (direct) return direct;

  const cat = categories.find((c) => c.slug === selectedCategorySlug);
  if (cat?.parentSlug) {
    const fromParent = RETAIL_DEPARTMENTS.find((d) => d.slug === cat.parentSlug);
    if (fromParent) return fromParent;
  }

  for (const d of RETAIL_DEPARTMENTS) {
    const subs = subMap.get(d.slug) ?? [];
    if (subs.some((s) => s.slug === selectedCategorySlug)) return d;
  }
  return null;
}
