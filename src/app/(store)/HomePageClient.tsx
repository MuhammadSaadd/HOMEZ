'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import HeroBanner from '@/components/home/HeroBanner';
import ThinTrustStrip from '@/components/home/ThinTrustStrip';
import CategoryVisualStrip from '@/components/home/CategoryVisualStrip';
import PremiumPromiseSection from '@/components/home/PremiumPromiseSection';
import StoreSupportBand from '@/components/home/StoreSupportBand';
import HomeMerchandisingRails from '@/components/home/HomeMerchandisingRails';
import HomeCatalogSections from '@/components/home/HomeCatalogSections';
import TrustedBrandsStrip from '@/components/home/TrustedBrandsStrip';
import HomeCoffeeBundlesRail from '@/components/home/HomeCoffeeBundlesRail';
import SafeImage from '@/components/ui/SafeImage';
import ServiceState from '@/components/ui/ServiceState';
import { useLanguage } from '@/context/LanguageContext';
import { seedDepartmentAvailability } from '@/lib/departmentAvailability';
import { CatalogIndexError, getCatalogIndexRaw } from '@/lib/catalogIndexClient';
import { supabase } from '@/lib/supabase';
import { Product } from '@/types';
import { safeHref } from '@/lib/urlSafety';
import {
  type HomepageSection,
  isSectionActive,
  normalizeHomepageSections,
  sortHomepageSections,
  whitelistPublicHomepageMetadata,
} from '@/lib/homepageSections';
import {
  HOMEPAGE_PRODUCT_FALLBACK_SELECT,
  normalizeProductRows,
} from '@/lib/homepageMerchandising';
import { PUBLIC_HOMEPAGE_SECTION_SELECT } from '@/lib/publicCatalogSelect';

type CatalogState = 'loading' | 'ready' | 'unavailable';

async function loadCatalog(): Promise<{ products: Product[]; ok: boolean }> {
  try {
    const items = await getCatalogIndexRaw();
    if (items.length > 0) return { products: normalizeProductRows(items), ok: true };
  } catch (e) {
    /* The API already tried the database; a second (retried) client query would only add wait time. */
    if (e instanceof CatalogIndexError && e.status === 503) return { products: [], ok: false };
    /* otherwise fall through to the direct query */
  }
  try {
    const pq = await supabase
      .from('products')
      .select(HOMEPAGE_PRODUCT_FALLBACK_SELECT)
      .eq('is_active', true)
      .eq('client_approved', true)
      .or('price.gt.0,price_egp.gt.0')
      .limit(240);
    if (pq.error || !Array.isArray(pq.data)) return { products: [], ok: false };
    return { products: normalizeProductRows(pq.data as unknown as Record<string, unknown>[]), ok: true };
  } catch {
    return { products: [], ok: false };
  }
}

function toHomepageSections(rows: Record<string, unknown>[]): HomepageSection[] {
  const rawHp = rows.map((row) => ({
    ...row,
    metadata: whitelistPublicHomepageMetadata(row.metadata),
  }));
  return sortHomepageSections(normalizeHomepageSections(rawHp));
}

async function loadHomepageSections(): Promise<HomepageSection[]> {
  try {
    const { data, error } = await supabase
      .from('homepage_sections')
      .select(PUBLIC_HOMEPAGE_SECTION_SELECT)
      .order('sort_order', { ascending: true })
      .limit(50);
    if (error) return [];
    const rawHp = ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => ({
      ...row,
      metadata: whitelistPublicHomepageMetadata(row.metadata),
    }));
    return sortHomepageSections(normalizeHomepageSections(rawHp));
  } catch {
    return [];
  }
}

export interface HomeInitialData {
  /** Slim catalogue rows read on the server (cached); null when the server could not read them. */
  initialItems: Record<string, unknown>[] | null;
  /** Public homepage CMS rows; null when the server could not read them. */
  initialSectionRows: Record<string, unknown>[] | null;
}

export default function HomePageClient({ initialItems, initialSectionRows }: HomeInitialData) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  // Seeded from the server so the first HTML already contains the rails and banners.
  const [products, setProducts] = useState<Product[]>(() => (initialItems ? normalizeProductRows(initialItems) : []));
  const [homepageSections, setHomepageSections] = useState<HomepageSection[]>(() =>
    initialSectionRows ? toHomepageSections(initialSectionRows) : [],
  );
  const [catalogState, setCatalogState] = useState<CatalogState>(initialItems ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Server data present: the first attempt needs no request. "Try again" (attempt > 0) refetches.
    if (initialItems && attempt === 0) return;
    let active = true;
    setCatalogState('loading');
    void Promise.all([loadCatalog(), loadHomepageSections()]).then(([catalog, sections]) => {
      if (!active) return;
      setProducts(catalog.products);
      if (catalog.ok) seedDepartmentAvailability(catalog.products);
      setHomepageSections(sections);
      setCatalogState(catalog.ok ? 'ready' : 'unavailable');
    });
    return () => {
      active = false;
    };
  }, [attempt, initialItems]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  /* Bundles are machine + add-on sets: skip their request entirely when no coffee machines are stocked. */
  const hasCoffeeMachines = useMemo(() => products.some((p) => p.categoryParent === 'Coffee Machines'), [products]);

  function getSectionText(en: string, arText: string) {
    return ar ? (arText || en) : en;
  }

  const promoSection = homepageSections.find((s) => s.sectionKey === 'promo_banner' && isSectionActive(s));
  const installmentSection = homepageSections.find((s) => s.sectionKey === 'installment_bar' && isSectionActive(s));
  const customBannerSections = homepageSections
    .filter((section) => section.sectionType === 'custom_banner' && isSectionActive(section))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const promoMerchandising = promoSection
    ? {
        title: (ar ? promoSection.titleAr : promoSection.title) || promoSection.title,
        subtitle: (ar ? promoSection.subtitleAr : promoSection.subtitle) || promoSection.subtitle,
        image: promoSection.imageUrl || '',
        url: safeHref(promoSection.buttonUrl, '/products'),
        isActive: isSectionActive(promoSection),
      }
    : undefined;

  const installmentData = installmentSection
    ? {
        title: (ar ? installmentSection.titleAr : installmentSection.title) || installmentSection.title || '',
        subtitle: (ar ? installmentSection.subtitleAr : installmentSection.subtitle) || installmentSection.subtitle || '',
        badges: Array.isArray(installmentSection.metadata?.['badges'])
          ? (installmentSection.metadata?.['badges'] as string[]).filter(Boolean)
          : [],
      }
    : undefined;

  return (
    <div>
      <HeroBanner promo={promoMerchandising} />
      <ThinTrustStrip />
      <CategoryVisualStrip />

      {catalogState === 'loading' ? (
        <section className="container-main py-10" aria-busy="true" aria-label={ar ? 'جاري تحميل المنتجات' : 'Loading products'}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-store-divider bg-white p-3">
                <div className="aspect-square rounded-lg skeleton-shimmer" />
                <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                <div className="mt-2 h-3 w-1/2 rounded skeleton-shimmer" />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {catalogState === 'unavailable' ? (
        <section className="container-main py-12">
          <ServiceState kind="unavailable" onRetry={retry} />
        </section>
      ) : null}

      {catalogState === 'ready' ? (
        <>
          <HomeCatalogSections products={products} />
          <HomeMerchandisingRails products={products} ar={ar} />
          {hasCoffeeMachines ? <HomeCoffeeBundlesRail products={products} /> : null}
        </>
      ) : null}

      {catalogState === 'ready' ? <TrustedBrandsStrip products={products} maxBrands={10} /> : null}

      {customBannerSections.map((section) => {
        const title = getSectionText(section.title, section.titleAr);
        if (!title) return null;
        const subtitle = getSectionText(section.subtitle, section.subtitleAr);
        const badge = section.badge ? getSectionText(section.badge, section.badgeAr) : '';
        const buttonLabel = getSectionText(section.buttonLabel, section.buttonLabelAr) || (ar ? 'تصفح' : 'Explore');
        const href = safeHref(section.buttonUrl, '/products');
        return (
          <section key={section.id} className="bg-store-ivory py-8 md:py-10">
            <div className="container-main">
              <div className="rounded-xl border border-store-divider bg-white p-5 md:p-7">
                <div className="grid gap-4 md:grid-cols-[1fr_280px] md:items-center">
                  <div>
                    {badge ? <p className="section-kicker">{badge}</p> : null}
                    <h2 className="mt-1 font-display text-2xl font-bold text-store-navy">{title}</h2>
                    {subtitle && <p className="mt-2 text-[15px] text-store-muted">{subtitle}</p>}
                    <Link href={href} className="btn-primary mt-4">
                      {buttonLabel}
                    </Link>
                  </div>
                  {section.imageUrl && (
                    <SafeImage
                      src={section.imageUrl}
                      alt=""
                      className="h-40 w-full max-w-full rounded-lg object-cover"
                      loading="lazy"
                    />
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}

      <PremiumPromiseSection />
      <StoreSupportBand installment={installmentData} />
    </div>
  );
}
