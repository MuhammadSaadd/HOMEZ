'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import ProductRail from '@/components/home/ProductRail';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_CHILD_CHIPS, RETAIL_PARENT_NAV, productMatchesCanonicalChild, productMatchesCanonicalParent } from '@/lib/catalog/retailBrowsing';
import { publicBrandLabel } from '@/lib/brandDisplay';
import type { Product } from '@/types';

const MAX_RAIL = 8;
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
    const vgr = pool.filter((p) => publicBrandLabel(p.brand).toLowerCase() === 'vgr').sort(priceFirst).slice(0, MAX_RAIL);

    // New arrivals only when publication dates genuinely differ (a bulk import shares one timestamp).
    const dated = pool.filter((p) => p.createdAt && !Number.isNaN(Date.parse(p.createdAt)));
    const times = dated.map((p) => Date.parse(p.createdAt as string));
    const spread = times.length ? Math.max(...times) - Math.min(...times) : 0;
    const arrivals = spread > DAY_MS
      ? dated.sort((a, b) => Date.parse(b.createdAt as string) - Date.parse(a.createdAt as string)).slice(0, MAX_RAIL)
      : [];
    return { categories, featured, personal, appliances, vgr, arrivals };
  }, [products]);

  return (
    <>
      {data.categories.length > 0 && (
        <section className="store-section border-b border-store-divider bg-white py-10 md:py-12">
          <div className="container-main">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="section-heading">{ar ? 'تسوق حسب القسم' : 'Shop by category'}</h2>
              <Link href="/products" className="shrink-0 text-sm font-semibold text-store-navy underline underline-offset-4">
                {ar ? 'عرض كل المنتجات' : 'View all products'}
              </Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {data.categories.map((c) => (
                <li key={c.href}>
                  <Link href={c.href} className="flex min-h-[64px] items-center justify-between gap-2 rounded-xl border border-store-divider bg-ivory-50 px-4 py-3 text-sm font-semibold text-store-navy transition-colors hover:border-store-navy/40">
                    <span>{ar ? c.labelAr : c.labelEn}</span>
                    <span className="text-xs font-medium text-store-muted" dir="ltr">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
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
        <ProductRail title="Shop small appliances" titleAr="تسوق الأجهزة الصغيرة" products={data.appliances} tone="ivory" viewAllHref="/products?category=small-appliances" imageLoading="lazy" />
      )}
      {data.vgr.length > 0 && (
        <ProductRail title="Explore VGR" titleAr="اكتشف VGR" products={data.vgr} tone="white" viewAllHref="/products?brand=VGR" imageLoading="lazy" />
      )}
      {data.arrivals.length > 0 && (
        <ProductRail title="New arrivals" titleAr="وصل حديثًا" products={data.arrivals} tone="ivory" viewAllHref="/products" imageLoading="lazy" />
      )}
    </>
  );
}
