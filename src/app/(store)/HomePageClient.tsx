'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import PromoCarousel from '@/components/home/PromoCarousel';
import type { PublicBanner } from '@/lib/banners';
import ThinTrustStrip from '@/components/home/ThinTrustStrip';
import TrustedBrandsStrip from '@/components/home/TrustedBrandsStrip';
import ProductRail from '@/components/home/ProductRail';
import { CoffeeCorner, JustAdded, KitchenEssentials, NovemberPicks, OffersRail, PersonalCarePicks } from '@/components/home/MerchSections';
import ServiceState from '@/components/ui/ServiceState';
import { useLanguage } from '@/context/LanguageContext';
import { seedDepartmentAvailability } from '@/lib/departmentAvailability';
import { getCatalogIndexRaw } from '@/lib/catalogIndexClient';
import { Product } from '@/types';
import { normalizeProductRows } from '@/lib/homepageMerchandising';
import { hasApprovedPrice, marketComparisonOf, validCompareAt, type MarketReference } from '@/lib/pricing';
import { MAX_FEATURED, SECTION_MAX, type HomepageSettings, type MerchKey } from '@/lib/storefrontSettings';
import { NOVEMBER_CAMPAIGN_END_MS, isNovemberCampaignLive } from '@/lib/campaign';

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
const NO_REFS: Record<string, MarketReference> = {};

/** Saving % that qualifies a product for Offers: a genuine homeX discount, else an active market comparison (>= 5%, enforced in marketComparisonOf). */
function offerSaving(p: Product, refs: Record<string, MarketReference>): number | null {
  if (!purchasable(p)) return null;
  const old = validCompareAt(p.price, p.oldPrice);
  if (old !== null) return ((old - p.price) / old) * 100;
  const m = marketComparisonOf(p.price, refs[String(p.id)]);
  return m ? m.percent : null;
}

const DEPT: Record<'coffee' | 'kitchen' | 'personal', string[]> = {
  coffee: ['Coffee Machines'],
  kitchen: ['Kitchen Appliances'],
  personal: ['Personal Care'],
};

/** Interleave coffee and kitchen products so an automatic November Picks set is balanced. */
function interleave(pool: Product[]): Product[] {
  const coffee = pool.filter((p) => p.categoryParent === 'Coffee Machines');
  const kitchen = pool.filter((p) => p.categoryParent === 'Kitchen Appliances');
  const out: Product[] = [];
  for (let i = 0; i < Math.max(coffee.length, kitchen.length); i++) {
    if (kitchen[i]) out.push(kitchen[i]);
    if (coffee[i]) out.push(coffee[i]);
  }
  return out;
}
const newestFirst = (pool: Product[]) => [...pool].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

/** Owner picks in order (still filtered for eligibility), else a brand-diverse automatic pick; skips SKUs already used above. */
function pick(pool: Product[], ids: string[], max: number, used: Set<string>, eligible: (p: Product) => boolean, keepOrder = false): Product[] {
  const byId = new Map(pool.map((p) => [String(p.id), p]));
  const out: Product[] = [];
  const take = (p: Product | undefined) => {
    if (p && eligible(p) && !used.has(String(p.id)) && !out.includes(p) && out.length < max) out.push(p);
  };
  if (ids.length) ids.forEach((id) => take(byId.get(id)));
  else {
    const candidates = pool.filter(eligible);
    const brands = new Set<string>();
    if (!keepOrder) for (const p of candidates) {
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
  /** Server's view of the November campaign window at render time (keeps hydration consistent). */
  campaignLive?: boolean;
  /** Owner-approved, enabled market comparisons (price + date only), read on the server. */
  marketRefs?: Record<string, MarketReference>;
}

/** Storefront homepage: hero, brands and owner-curated merchandising sections, each with its own layout. */
export default function HomePageClient({ initialItems, banners, settings, campaignLive = true, marketRefs = NO_REFS }: HomeInitialData) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  // November campaign: starts from the server's value, re-checked on the client and switched off exactly at the deadline.
  const [novemberLive, setNovemberLive] = useState(campaignLive);
  useEffect(() => {
    if (!isNovemberCampaignLive()) { setNovemberLive(false); return; }
    const ms = NOVEMBER_CAMPAIGN_END_MS - Date.now();
    if (ms > 2_000_000_000) return; // beyond setTimeout range; a later visit picks it up
    const id = window.setTimeout(() => setNovemberLive(false), ms + 50);
    return () => window.clearTimeout(id);
  }, []);
  const endNovember = useCallback(() => setNovemberLive(false), []);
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
      if (key === 'offers') {
        // Biggest genuine saving first; owner-picked products keep their order.
        const saving = new Map(products.map((p) => [String(p.id), offerSaving(p, marketRefs)]));
        const pool = products.filter((p) => saving.get(String(p.id)) != null)
          .sort((a, b) => (saving.get(String(b.id)) ?? 0) - (saving.get(String(a.id)) ?? 0));
        res.offers = pick(pool, settings.merch.offers.product_ids, SECTION_MAX.offers, used, (p) => saving.get(String(p.id)) != null);
      }
      else if (key === 'picks') {
        const eligiblePick = (p: Product) => purchasable(p) && ['Coffee Machines', 'Kitchen Appliances'].includes(p.categoryParent ?? '');
        // Interleave only what is still free after the sections above, so the automatic set stays balanced.
        res.picks = pick(interleave(products.filter((p) => !used.has(String(p.id)) && eligiblePick(p))), settings.merch.picks.product_ids,
          SECTION_MAX.picks, used, eligiblePick, true);
      } else if (key === 'justadded') {
        res.justadded = pick(newestFirst(products), settings.merch.justadded.product_ids, SECTION_MAX.justadded, used, purchasable, true);
      } else if (key === 'coffee' || key === 'kitchen' || key === 'personal') {
        const depts = DEPT[key];
        const max = key === 'coffee' ? (settings.merch.coffee.image_url ? 6 : 7) : SECTION_MAX[key];
        res[key] = pick(products, settings.merch[key].product_ids, max, used, (p) => purchasable(p) && depts.includes(p.categoryParent ?? ''));
      } else if (key === 'featured') res.featured = pick(products, settings.featured_ids, MAX_FEATURED, used, purchasable);
    }
    return res;
  }, [products, settings, marketRefs]);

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
      case 'picks':
        return novemberLive ? (
          <NovemberPicks key="picks" section={settings.merch.picks} products={picks.picks ?? []} curated countdown={settings.countdown_enabled} onCampaignEnd={endNovember} />
        ) : null;
      case 'justadded':
        return <JustAdded key="justadded" section={settings.merch.justadded} products={picks.justadded ?? []} curated={false} />;
      case 'offers':
        return (
          <OffersRail key="offers" products={picks.offers ?? []} curated
            section={novemberLive || !/november|نوفمبر/i.test(settings.merch.offers.title_en + settings.merch.offers.title_ar)
              ? settings.merch.offers
              : { ...settings.merch.offers, title_en: 'Offers', title_ar: 'العروض' }} />
        );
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
