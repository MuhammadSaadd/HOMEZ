'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import HeroBanner from '@/components/home/HeroBanner';
import ThinTrustStrip from '@/components/home/ThinTrustStrip';
import StartHereSection from '@/components/home/StartHereSection';
import CategoryVisualStrip from '@/components/home/CategoryVisualStrip';
import PremiumPromiseSection from '@/components/home/PremiumPromiseSection';
import StoreSupportBand from '@/components/home/StoreSupportBand';
import HomeMerchandisingRails from '@/components/home/HomeMerchandisingRails';
import TrustedBrandsStrip from '@/components/home/TrustedBrandsStrip';
import HomeCoffeeBundlesRail from '@/components/home/HomeCoffeeBundlesRail';
import SafeImage from '@/components/ui/SafeImage';
import { useLanguage } from '@/context/LanguageContext';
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
import { buildProfessionalHeroSlides } from '@/lib/homepageHeroProfessional';
import type { HeroSlide } from '@/components/home/HeroBanner';
import {
  HOMEPAGE_PRODUCT_FALLBACK_SELECT,
  normalizeProductRows,
} from '@/lib/homepageMerchandising';
import { PUBLIC_HOMEPAGE_SECTION_SELECT } from '@/lib/publicCatalogSelect';

export default function HomePageClient() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [products, setProducts] = useState<Product[]>([]);
  const [homepageSections, setHomepageSections] = useState<HomepageSection[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      setHomeLoading(true);
      const homepageResPromise = supabase
        .from('homepage_sections')
        .select(PUBLIC_HOMEPAGE_SECTION_SELECT)
        .order('sort_order', { ascending: true })
        .limit(50);

      const [catalogIdxRes, homepageTuple] = await Promise.all([
        fetch('/api/storefront/catalog-index'),
        homepageResPromise,
      ]);
      const { data: homepageData, error: homepageError } = homepageTuple;

      if (!active) return;

      let nextProducts: Product[] = [];
      if (catalogIdxRes.ok) {
        const parsed = await catalogIdxRes.json().catch(() => ({ ok: false })) as {
          ok?: boolean;
          items?: Record<string, unknown>[];
        };
        if (parsed.ok && Array.isArray(parsed.items) && parsed.items.length > 0) {
          nextProducts = normalizeProductRows(parsed.items);
        }
      }
      if (!nextProducts.length) {
        const pq = await supabase
          .from('products')
          .select(HOMEPAGE_PRODUCT_FALLBACK_SELECT)
          .eq('is_active', true)
          .eq('client_approved', true)
          .or('price.gt.0,price_egp.gt.0')
          .limit(240);
        if (!pq.error && Array.isArray(pq.data)) {
          nextProducts = normalizeProductRows(pq.data as unknown as Record<string, unknown>[]);
        }
      }
      setProducts(nextProducts);

      if (homepageError) {
        setHomepageSections([]);
      } else {
        const rawHp = ((homepageData ?? []) as unknown as Record<string, unknown>[]).map((row) => ({
          ...row,
          metadata: whitelistPublicHomepageMetadata(row.metadata),
        }));
        setHomepageSections(sortHomepageSections(normalizeHomepageSections(rawHp)));
      }
      setHomeLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const heroCatalogCandidates = useMemo(() => products.filter((p) => !!(p.marketPrice ?? 0) && (p.marketPrice ?? 0) > p.price && p.price > 0 && p.imageUrl && p.stockCount > 0),
    [products],
  );

  const heroCatalogImages = useMemo(
    () =>
      heroCatalogCandidates
        .map((p) => p.imageUrl?.trim())
        .filter((u): u is string => Boolean(u)),
    [heroCatalogCandidates],
  );

  const heroImagePool = useMemo(() => {
    const urls: string[] = [];
    const add = (u?: string) => {
      const t = u?.trim();
      if (t && !urls.includes(t)) urls.push(t);
    };
    products.forEach((p) => {
      add(p.imageUrl);
      (p.images ?? []).forEach((img) => add(img));
    });
    return urls;
  }, [products]);

  function getSectionText(en: string, arText: string) {
    return ar ? (arText || en) : en;
  }

  const heroSlides: HeroSlide[] = buildProfessionalHeroSlides(ar) as HeroSlide[];
  const promoSection = homepageSections.find((s) => s.sectionKey === 'promo_banner' && isSectionActive(s));
  const installmentSection = homepageSections.find((s) => s.sectionKey === 'installment_bar' && isSectionActive(s));
  const customBannerSections = homepageSections.filter(
    (section) => section.sectionType === 'custom_banner' && isSectionActive(section),
  ).sort((a, b) => a.sortOrder - b.sortOrder);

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

  if (homeLoading) {
    return (
      <div>
        <div className="min-h-[min(72vh,640px)] animate-pulse bg-store-navy md:min-h-[min(78vh,720px)]" />
        <div className="h-10 animate-pulse bg-white" />
        <div className="container-main py-8">
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-store-divider bg-white p-2.5">
                <div className="h-36 rounded-xl skeleton-shimmer md:h-44" />
                <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                <div className="mt-2 h-3 w-1/2 rounded skeleton-shimmer" />
                <div className="mt-4 h-9 rounded-xl skeleton-shimmer" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-soft-fade">
      <HeroBanner
        promo={promoMerchandising}
        heroSlides={heroSlides}
        heroCatalogImages={heroCatalogImages}
        heroImagePool={heroImagePool}
      />
      <ThinTrustStrip />
      <StartHereSection />
      <CategoryVisualStrip />
      <HomeMerchandisingRails products={products} ar={ar} />
      <HomeCoffeeBundlesRail products={products} />
      <TrustedBrandsStrip products={products} maxBrands={10} />

      {customBannerSections.map((section) => {
        const title = getSectionText(section.title, section.titleAr);
        const subtitle = getSectionText(section.subtitle, section.subtitleAr);
        const buttonLabel = getSectionText(section.buttonLabel, section.buttonLabelAr) || (ar ? 'تصفح' : 'Explore');
        const href = safeHref(section.buttonUrl, '/products');
        return (
          <section key={section.id} className="bg-store-ivory py-8 md:py-10">
            <div className="container-main">
              <div className="rounded-2xl border border-store-divider bg-white p-5 shadow-sm md:p-7">
                <div className="grid gap-4 md:grid-cols-[1fr_280px] md:items-center">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-store-wood">
                      {section.badge ? getSectionText(section.badge, section.badgeAr) : 'IM ZONE'}
                    </p>
                    <h2 className="mt-2 font-display text-2xl font-semibold text-store-navy">{title || 'IM ZONE'}</h2>
                    {subtitle && <p className="mt-2 text-sm text-store-muted">{subtitle}</p>}
                    <Link href={href} className="btn-primary mt-4 inline-flex">
                      {buttonLabel}
                    </Link>
                  </div>
                  {section.imageUrl && (
                    <SafeImage
                      src={section.imageUrl}
                      alt={title || 'Banner'}
                      className="h-40 w-full max-w-full rounded-xl border border-store-divider object-cover"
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
      <section className="store-section border-t border-store-divider bg-store-navy py-9 text-white md:py-11">
        <div className="container-main">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-store-wood">
              Store support
            </p>
            <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight md:text-[2rem]">
              {ar ? 'جاهز تختار المنتج المناسب؟' : 'Ready to choose the right product?'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/85 md:text-[15px]">
              {ar
                ? 'تصفح الأقسام أو تواصل معنا قبل الشراء للحصول على توصية مناسبة لاحتياجك.'
                : 'Browse departments or talk to us before buying for guidance that matches your need.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/products" className="inline-flex items-center rounded-lg border border-white bg-white px-5 py-2.5 text-sm font-semibold text-store-navy transition hover:bg-ivory-50">
                {ar ? 'تسوق المنتجات' : 'Shop products'}
              </Link>
              <Link href="/contact" className="inline-flex items-center rounded-lg border border-white/35 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-store-wood/60 hover:bg-white/15">
                {ar ? 'دعم قبل الشراء' : 'Support before buying'}
              </Link>
            </div>
          </div>
        </div>
      </section>
      <StoreSupportBand installment={installmentData} />
    </div>
  );
}
