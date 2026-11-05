'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import PromoCarousel from '@/components/home/PromoCarousel';
import type { PublicBanner } from '@/lib/banners';
import ThinTrustStrip from '@/components/home/ThinTrustStrip';
import TrustedBrandsStrip from '@/components/home/TrustedBrandsStrip';
import ProductRail from '@/components/home/ProductRail';
import ServiceState from '@/components/ui/ServiceState';
import { useLanguage } from '@/context/LanguageContext';
import { seedDepartmentAvailability } from '@/lib/departmentAvailability';
import { getCatalogIndexRaw } from '@/lib/catalogIndexClient';
import { Product } from '@/types';
import { normalizeProductRows } from '@/lib/homepageMerchandising';
import { hasApprovedPrice } from '@/lib/pricing';
import { MAX_FEATURED, type HomepageSettings } from '@/lib/storefrontSettings';

type CatalogState = 'loading' | 'ready' | 'unavailable';

async function loadCatalog(): Promise<{ products: Product[]; ok: boolean }> {
  try {
    const items = await getCatalogIndexRaw();
    return { products: normalizeProductRows(items), ok: items.length > 0 };
  } catch {
    return { products: [], ok: false };
  }
}

const hasPhoto = (p: Product) => Boolean(p.imageUrl || (p.images && p.images.length));
const purchasable = (p: Product) => hasApprovedPrice(p) && (p.stockCount ?? 0) > 0 && hasPhoto(p);

/** Owner-picked products (in the chosen order); otherwise a brand-diverse set of priced, in-stock products with photos. */
function pickFeatured(products: Product[], ids: string[]): Product[] {
  if (ids.length) {
    const byId = new Map(products.map((p) => [String(p.id), p]));
    return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p && purchasable(p))).slice(0, MAX_FEATURED);
  }
  const pool = products.filter(purchasable);
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const p of pool) {
    const b = (p.brand || '').toLowerCase();
    if (seen.has(b)) continue;
    seen.add(b);
    out.push(p);
    if (out.length >= MAX_FEATURED) return out;
  }
  for (const p of pool) {
    if (out.length >= MAX_FEATURED) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

export interface HomeInitialData {
  /** Slim catalogue rows read on the server (cached); null when the server could not read them. */
  initialItems: Record<string, unknown>[] | null;
  /** Live promotional banners (owner-managed). */
  banners: PublicBanner[];
  /** Owner-managed section toggles/order and featured products. */
  settings: HomepageSettings;
}

/** Focused storefront homepage: hero carousel, brands, one curated product rail and a factual trust line. */
export default function HomePageClient({ initialItems, banners, settings }: HomeInitialData) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [products, setProducts] = useState<Product[]>(() => (initialItems ? normalizeProductRows(initialItems) : []));
  const [catalogState, setCatalogState] = useState<CatalogState>(initialItems ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (initialItems && attempt === 0) return;
    let active = true;
    setCatalogState('loading');
    void loadCatalog().then((catalog) => {
      if (!active) return;
      setProducts(catalog.products);
      if (catalog.ok) seedDepartmentAvailability(catalog.products);
      setCatalogState(catalog.ok ? 'ready' : 'unavailable');
    });
    return () => {
      active = false;
    };
  }, [attempt, initialItems]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const featured = useMemo(() => pickFeatured(products, settings.featured_ids), [products, settings.featured_ids]);

  const render = (key: HomepageSettings['order'][number]) => {
    if (!settings.sections[key]) return null;
    switch (key) {
      case 'hero':
        return <PromoCarousel key="hero" banners={banners} />;
      case 'brands':
        return catalogState === 'ready' ? <TrustedBrandsStrip key="brands" products={products} maxBrands={10} /> : null;
      case 'featured':
        if (catalogState === 'loading') {
          return (
            <section key="featured" className="container-main py-10" aria-busy="true" aria-label={ar ? 'جاري تحميل المنتجات' : 'Loading products'}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-store-divider bg-white p-3">
                    <div className="aspect-square rounded-lg skeleton-shimmer" />
                    <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
            </section>
          );
        }
        if (catalogState === 'unavailable') {
          return (
            <section key="featured" className="container-main py-12">
              <ServiceState kind="unavailable" onRetry={retry} />
            </section>
          );
        }
        return featured.length ? (
          <ProductRail
            key="featured"
            title={settings.featured_title_en}
            titleAr={settings.featured_title_ar}
            products={featured}
            viewAllHref="/products"
            imageLoading="lazy"
          />
        ) : null;
      case 'trust':
        return <ThinTrustStrip key="trust" />;
      default:
        return null;
    }
  };

  return <div>{settings.order.map(render)}</div>;
}
