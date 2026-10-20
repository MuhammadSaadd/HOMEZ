'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import ProductRail from '@/components/home/ProductRail';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_CHILD_CHIPS, RETAIL_PARENT_NAV, productMatchesCanonicalChild, productMatchesCanonicalParent } from '@/lib/catalog/retailBrowsing';
import type { Product } from '@/types';

const MAX_RAIL = 8;
const POPULAR_COUNT = 8;
const DAY_MS = 86_400_000;

/**
 * Homepage sections built only from real public catalogue data. Nothing here is hardcoded per product:
 * featured items follow the owner's "featured" flag in admin; empty sections are not rendered.
 */
export default function HomeCatalogSections({ products }: { products: Product[] }) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const data = useMemo(() => {
    const pool = products.filter((p) => p.visible !== false);
    const byName = (a: Product, b: Product) => a.name.localeCompare(b.name);
    // Priced first (they can be ordered), then the rest; stable and deterministic.
    const priceFirst = (a: Product, b: Product) => Number(b.price > 0) - Number(a.price > 0) || byName(a, b);

    // A. categories with real counts (child shelves of each department)
    const tiles = new Map<string, { labelEn: string; labelAr: string; href: string; count: number }>();
    for (const p of pool) {
      const parent = RETAIL_PARENT_NAV.find(({ slug }) => productMatchesCanonicalParent(p, slug));
      if (!parent) continue;
      const chip = RETAIL_CHILD_CHIPS[parent.slug].find((c) => productMatchesCanonicalChild(p, parent.slug, c.slug));
      if (!chip) continue;
      const key = `${parent.slug}/${chip.slug}`;
      const cur = tiles.get(key);
      if (cur) cur.count += 1;
      else tiles.set(key, { labelEn: chip.labelEn, labelAr: chip.labelAr ?? chip.labelEn, href: `/products?category=${parent.slug}&child=${chip.slug}`, count: 1 });
    }
    const categories = Array.from(tiles.values()).sort((a, b) => b.count - a.count || a.labelEn.localeCompare(b.labelEn));

    const featured = pool.filter((p) => p.featuredHomepage || p.isFeatured).sort(priceFirst).slice(0, MAX_RAIL);
    const personal = pool.filter((p) => productMatchesCanonicalParent(p, 'personal-care')).sort(priceFirst).slice(0, MAX_RAIL);
    const appliances = pool
      .filter((p) => ['small-appliances', 'kitchen-appliances', 'coffee-machines'].some((s) => productMatchesCanonicalParent(p, s)))
      .sort(priceFirst)
      .slice(0, MAX_RAIL);
    
    // New arrivals only when publication dates genuinely differ (a bulk import shares one timestamp).
    const dated = pool.filter((p) => p.createdAt && !Number.isNaN(Date.parse(p.createdAt)));
    const times = dated.map((p) => Date.parse(p.createdAt as string));
    const spread = times.length ? Math.max(...times) - Math.min(...times) : 0;
    const arrivals = spread > DAY_MS
      ? dated.sort((a, b) => Date.parse(b.createdAt as string) - Date.parse(a.createdAt as string)).slice(0, MAX_RAIL)
      : [];
    return { categories, featured, personal, appliances, arrivals };
  }, [products]);

  return (
    <>
      {data.categories.length > 0 && (
        <section className="store-section border-b border-store-divider bg-white py-8 md:py-10" aria-labelledby="popular-categories">
          <div className="container-main">
            <div className="mb-4 flex items-end justify-between gap-4">
              <h2 id="popular-categories" className="section-heading">{ar ? 'الأكثر تصفحًا' : 'Popular categories'}</h2>
              <Link href="/products" className="shrink-0 text-sm font-semibold text-store-navy underline underline-offset-4">
                {ar ? 'كل المنتجات' : 'All products'}
              </Link>
            </div>
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
              {data.categories.slice(0, POPULAR_COUNT).map((c) => (
                <li key={c.href} className="shrink-0">
                  <Link href={c.href} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-store-divider bg-ivory-50 px-4 text-sm font-semibold text-store-navy transition-colors hover:border-store-navy/40">
                    <span>{ar ? c.labelAr : c.labelEn}</span>
                    <span className="text-xs font-medium text-homex-terracotta" dir="ltr">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {data.categories.length > POPULAR_COUNT && (
              <details className="group mt-4 rounded-xl border border-store-divider bg-ivory-50">
                <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-store-navy [&::-webkit-details-marker]:hidden">
                  <span>{ar ? `عرض كل الأقسام (${data.categories.length})` : `View all categories (${data.categories.length})`}</span>
                  <span aria-hidden className="text-lg leading-none transition-transform group-open:rotate-45">+</span>
                </summary>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-store-divider px-4 py-3 md:grid-cols-4">
                  {data.categories.map((c) => (
                    <li key={c.href}>
                      <Link href={c.href} className="flex min-h-[40px] items-center justify-between gap-2 text-sm text-store-navy hover:text-homex-terracotta">
                        <span>{ar ? c.labelAr : c.labelEn}</span>
                        <span className="text-xs text-store-muted" dir="ltr">{c.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </section>
      )}
      {data.featured.length > 0 && (
        <ProductRail title="Featured products" titleAr="منتجات مختارة" products={data.featured} tone="ivory" viewAllHref="/products" imageLoading="lazy" />
      )}
      {data.personal.length > 0 && (
        <ProductRail title="Personal care essentials" titleAr="أساسيات العناية الشخصية" products={data.personal} tone="white" viewAllHref="/products?category=personal-care" imageLoading="lazy" />
      )}
      {data.appliances.length > 0 && (
        <ProductRail title="Kitchen, coffee and small appliances" titleAr="المطبخ والقهوة والأجهزة الصغيرة" products={data.appliances} tone="ivory" viewAllHref="/products?category=small-appliances" imageLoading="lazy" />
      )}
      {data.arrivals.length > 0 && (
        <ProductRail title="New arrivals" titleAr="وصل حديثًا" products={data.arrivals} tone="ivory" viewAllHref="/products" imageLoading="lazy" />
      )}
    </>
  );
}
