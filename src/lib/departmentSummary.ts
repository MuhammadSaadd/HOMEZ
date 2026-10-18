import type { Product } from '@/types';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { RETAIL_CHILD_CHIPS, chipsWithCounts, productMatchesCanonicalParent } from '@/lib/catalog/retailBrowsing';

/** Which departments have approved products, and their real child shelves. Pure: safe on server and client. */
export type DepartmentChild = { en: string; ar: string };
export type DepartmentStats = { count: number; children: DepartmentChild[] };
export type DepartmentAvailability =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; bySlug: Record<string, DepartmentStats> };

export function summarizeDepartments(products: Product[]): Record<string, DepartmentStats> {
  const out: Record<string, DepartmentStats> = {};
  for (const dept of RETAIL_DEPARTMENTS) {
    const inDept = products.filter((p) => productMatchesCanonicalParent(p, dept.slug));
    if (!inDept.length) continue;
    const chips = chipsWithCounts({ parentSlug: dept.slug, chips: RETAIL_CHILD_CHIPS[dept.slug] ?? [], products: inDept });
    out[dept.slug] = {
      count: inDept.length,
      children: chips.slice(0, 3).map((c) => ({ en: c.labelEn, ar: c.labelAr })),
    };
  }
  return out;
}
