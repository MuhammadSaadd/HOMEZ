'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import PromoCarousel from '@/components/home/PromoCarousel';
import type { PublicBanner } from '@/lib/banners';
import ThinTrustStrip from '@/components/home/ThinTrustStrip';
import TrustedBrandsStrip from '@/components/home/TrustedBrandsStrip';
import ProductRail from '@/components/home/ProductRail';
import { CoffeeCorner, KitchenEssentials, OffersRail, PersonalCarePicks } from '@/components/home/MerchSections';
import ServiceState from '@/components/ui/ServiceState';
import { useLanguage } from '@/context/LanguageContext';
import { seedDepartmentAvailability } from '@/lib/departmentAvailability';
import { getCatalogIndexRaw } from '@/lib/catalogIndexClient';
import { Product } from '@/types';
import { normalizeProductRows } from '@/lib/homepageMerchandising';
import { hasApprovedPrice, validCompareAt } from '@/lib/pricing';
import { MAX_FEATURED, MAX_SECTION_PRODUCTS, type HomepageSettings, type MerchKey } from '@/lib/storefrontSettings';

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
/** Shoppable = approved price, in stock, real photo. Price-pending products never appear in these sections. */
const purchasable = (p: Product) => hasApprovedPrice(p) && (p.stockCount ?? 0) > 0 && hasPhoto(p);
const isOffer = (p: Product) => purchasable(p) && validCompareAt(p.price, p.oldPrice) !== null;

const DEPT: Record<Exclude<MerchKey, 'offers'>, string[]> = {
  coffee: ['Coffee Machines'],
  kitchen: ['Kitchen Appliances'],
  personal: ['Personal Care'],
};

/** Owner picks in order (still filtered for eligibility), else a brand-diverse automatic pick; skips SKUs already used above. */
function pick(pool: Product[], ids: string[], max: number, used: Set<string>, eligible: (p: Product) => boolean): Product[] {
  const byId = new Map(pool.map((p) => [String(p.id), p]));
  const out: Product[] = [];
  const take = (p: Product | undefined) => {
    if (p && eligible(p) && !used.has(String(p.id)) && !out.includes(p) && out.length < max) out.push(p);
  };
  if (ids.length) ids.forEach((id) => take(byId.get(id)));
  else {
    const candidates = pool.filter(eligible);
    const brands = new Set<string>();
    for (const p of candidates) {
      const b = (p.brand || '').toLowerCase();
      if (!brands.has(b)) { brands.add(b); take(p); }
    }
    candidates.forEach(take);
  }
  out.forEach((p) => used.add(String(p.id)));
  return out;
}

export interface HomeInitialData {
  /** Slim catalogue rows read on the server (cached); null when the server could not read them. */
  initialItems: Record<string, unknown>[] | null;
  /** Live promotional banners (owner-managed). */
  banners: PublicBanner[];
  /** Owner-managed section toggles/order and curated products. */
  settings: HomepageSettings;
}

/** Storefront homepage: hero, brands and owner-curated merchandising sections, each with its own layout. */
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

  /** Sections are filled in display order so a product is shown once on the page. */
  const picks = useMemo(() => {
    const used = new Set<string>();
    const res: Partial<Record<MerchKey | 'featured', Product[]>> = {};
    for (const key of settings.order) {
      if (!settings.sections[key]) continue;
      if (key === 'offers') res.offers = pick(products, settings.merch.offers.product_ids, MAX_SECTION_PRODUCTS, used, isOffer);
      else if (key === 'coffee' || key === 'kitchen' || key === 'personal') {
        const depts = DEPT[key];
        const max = key === 'coffee' ? (settings.merch.coffee.image_url ? 6 : 7) : MAX_SECTION_PRODUCTS;
        res[key] = pick(products, settings.merch[key].product_ids, max, used, (p) => purchasable(p) && depts.includes(p.categoryParent ?? ''));
      } else if (key === 'featured') res.featured = pick(products, settings.featured_ids, MAX_FEATURED, used, purchasable);
    }
    return res;
  }, [products, settings]);

  const render = (key: HomepageSettings['order'][number]) => {
    if (!settings.sections[key]) return null;
    if (key === 'hero') return <PromoCarousel key="hero" banners={banners} />;
    if (key === 'trust') return <ThinTrustStrip key="trust" />;
    if (catalogState === 'loading') {
      return key === 'brands' ? (
        <section key="loading" className="container-main py-10" aria-busy="true" aria-label={ar ? 'جاري تحميل المنتجات' : 'Loading products'}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-store-divider bg-white p-3">
                <div className="aspect-square rounded-lg skeleton-shimmer" />
                <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
              </div>
            ))}
          </div>
        </section>
      ) : null;
    }
    if (catalogState === 'unavailable') {
      return key === 'brands' ? (
        <section key="unavailable" className="container-main py-12">
          <ServiceState kind="unavailable" onRetry={retry} />
        </section>
      ) : null;
    }
    switch (key) {
      case 'brands':
        return <TrustedBrandsStrip key="brands" products={products} maxBrands={10} />;
      case 'coffee':
        return <CoffeeCorner key="coffee" section={settings.merch.coffee} products={picks.coffee ?? []} curated={settings.merch.coffee.product_ids.length > 0} />;
      case 'offers':
        return <OffersRail key="offers" section={settings.merch.offers} products={picks.offers ?? []} curated />;
      case 'kitchen':
        return <KitchenEssentials key="kitchen" section={settings.merch.kitchen} products={picks.kitchen ?? []} curated={settings.merch.kitchen.product_ids.length > 0} />;
      case 'personal':
        return <PersonalCarePicks key="personal" section={settings.merch.personal} products={picks.personal ?? []} curated={settings.merch.personal.product_ids.length > 0} />;
      case 'featured':
        return (picks.featured ?? []).length ? (
          <ProductRail key="featured" title={settings.featured_title_en} titleAr={settings.featured_title_ar} products={picks.featured ?? []} viewAllHref="/products" />
        ) : null;
      default:
        return null;
    }
  };

  return <div>{settings.order.map(render)}</div>;
}
