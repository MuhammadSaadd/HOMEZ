'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Bean, ChevronLeft, ChevronRight, Coffee, Home, UtensilsCrossed } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import SafeImage from '@/components/ui/SafeImage';
import { safeHref } from '@/lib/urlSafety';

export type HeroSlide = {
  id: string;
  title: string;
  subtitle: string;
  desktopImage: string;
  mobileImage: string;
  buttonLabel: string;
  buttonUrl: string;
  badge: string;
  isActive: boolean;
  /** When set, replaces the default “Browse coffee machines” middle CTA */
  midLink?: { href: string; labelEn: string; labelAr: string };
};

interface HeroBannerProps {
  hero?: {
    title: string;
    subtitle: string;
    image: string;
    buttonLabel: string;
    buttonUrl: string;
    isActive: boolean;
  };
  promo?: {
    title: string;
    subtitle: string;
    image: string;
    url: string;
    isActive: boolean;
  };
  heroSlides?: HeroSlide[];
  /** Featured / priority product image URLs (same as Best Sellers order) */
  heroCatalogImages?: string[];
  /** All unique product image URLs from loaded catalog (for hero when featured has no art) */
  heroImagePool?: string[];
}

const ROTATE_MS = 4800;

function buildCandidateUrls(slide: HeroSlide, featured: string[], pool: string[]): string[] {
  const out: string[] = [];
  const add = (u?: string) => {
    const t = u?.trim();
    if (t && !out.includes(t)) out.push(t);
  };
  add(slide.desktopImage || slide.mobileImage);
  featured.forEach((f) => add(f));
  pool.forEach((p) => add(p));
  return out;
}

function HeroStageBranded() {
  return (
    <div className="relative flex h-full min-h-[220px] w-full flex-col items-center justify-end overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#f7f4ed] to-[#e8e2d6] p-6 shadow-[0_28px_56px_rgba(0,0,0,0.38)] md:min-h-[300px] md:p-8">
      <div
        className="absolute inset-0 opacity-[0.2]"
        style={{
          backgroundImage: `linear-gradient(rgba(12,24,40,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(12,24,40,0.08) 1px, transparent 1px)`,
          backgroundSize: '14px 14px',
        }}
        aria-hidden
      />
      <div className="relative z-[1] flex flex-1 flex-col items-center justify-center pb-6">
        <div className="flex items-end justify-center gap-4 md:gap-6">
          <span className="rounded-2xl border border-store-navy/15 bg-white/85 p-3 shadow-md transition-transform duration-300 animate-hero-icon-orbit md:p-4">
            <Coffee className="text-store-navy/85" size={36} strokeWidth={1.35} aria-hidden />
          </span>
          <span className="-mt-4 rounded-2xl border border-store-wood/40 bg-white/90 p-3 shadow-lg md:p-4">
            <UtensilsCrossed className="text-store-wood" size={40} strokeWidth={1.35} aria-hidden />
          </span>
          <span className="rounded-2xl border border-store-navy/15 bg-white/85 p-3 shadow-md transition-transform duration-300 animate-hero-icon-orbit-reverse md:p-4">
            <Home className="text-store-navy/85" size={34} strokeWidth={1.35} aria-hidden />
          </span>
        </div>
        <div className="mt-5 flex items-center gap-2">
          <Bean className="text-store-wood/90" size={14} strokeWidth={2} aria-hidden />
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.35em] text-store-navy/55">Appliances & coffee</span>
          <Bean className="text-store-wood/90" size={14} strokeWidth={2} aria-hidden />
        </div>
      </div>
      <div className="relative z-[1] h-1 w-24 rounded-full bg-gradient-to-r from-transparent via-store-wood to-transparent opacity-90" aria-hidden />
    </div>
  );
}

function HeroCascadeVisual({
  slide,
  slideIndex,
  featuredUrls,
  poolUrls,
  active,
}: {
  slide: HeroSlide;
  slideIndex: number;
  featuredUrls: string[];
  poolUrls: string[];
  active: boolean;
}) {
  const candidates = useMemo(() => buildCandidateUrls(slide, featuredUrls, poolUrls), [slide, featuredUrls, poolUrls]);

  const candidateKey = useMemo(() => candidates.join('|'), [candidates]);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (active) setAttempt(0);
  }, [active, slide.id, candidateKey]);

  const src = attempt < candidates.length ? candidates[attempt] : '';
  const exhausted = !src;

  const stageWrap = (
    inner: ReactNode,
    withWoodAccent: boolean,
  ) => (
    <div className="relative flex min-h-[220px] flex-1 flex-col justify-center md:min-h-[300px]">
      <div className="pointer-events-none absolute inset-x-[12%] top-[8%] h-[58%] rounded-[40%] bg-white/[0.06] blur-3xl" aria-hidden />
      <div className="relative rounded-2xl border border-white/12 bg-gradient-to-b from-[#fdfcfa] to-[#ebe4d9] p-6 shadow-[0_32px_64px_rgba(0,0,0,0.42)] md:p-8">
        {withWoodAccent && (
          <div className="pointer-events-none absolute start-6 top-4 z-[2] h-px w-16 rounded-full bg-gradient-to-r from-store-wood via-store-wood/70 to-transparent opacity-90 md:start-8" aria-hidden />
        )}
        {inner}
      </div>
    </div>
  );

  if (exhausted) {
    return (
      <div className="relative flex min-h-[220px] flex-1 items-center justify-center md:min-h-[300px]">
        <div className="relative w-full max-w-lg animate-hero-visual-float">
          <HeroStageBranded />
        </div>
      </div>
    );
  }

  return stageWrap(
    <div className="relative flex min-h-[180px] items-center justify-center md:min-h-[240px]">
      <div className="animate-hero-visual-float flex max-h-[min(52vh,440px)] w-full items-center justify-center md:max-h-[min(48vh,500px)]">
        <Image
          key={`${slide.id}-${attempt}-${src}`}
          src={src}
          alt=""
          width={640}
          height={480}
          unoptimized
          className="relative z-[1] h-auto max-h-[min(52vh,420px)] w-full max-w-md object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.28)] md:max-h-[min(48vh,480px)] md:max-w-lg"
          priority={slideIndex === 0}
          onError={() => {
            setAttempt((a) => {
              if (a < candidates.length - 1) return a + 1;
              return candidates.length;
            });
          }}
        />
      </div>
    </div>,
    true,
  );
}

export default function HeroBanner({
  hero,
  promo,
  heroSlides = [],
  heroCatalogImages = [],
  heroImagePool = [],
}: HeroBannerProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const featuredUrls = useMemo(
    () => heroCatalogImages.map((u) => u.trim()).filter(Boolean),
    [heroCatalogImages],
  );

  const poolUrls = useMemo(() => heroImagePool.map((u) => u.trim()).filter(Boolean), [heroImagePool]);

  const fallbackSlides: HeroSlide[] = useMemo(
    () => [
      {
        id: 'fb-storefront-main',
        title:
          ar
            ? 'مستلزمات المنزل بثقة واختيار واضح'
            : 'Home essentials, chosen with confidence',
        subtitle:
          ar
            ? 'ماكينات قهوة، أجهزة منزلية، منتجات العناية وقطع غيار — أسعار بالجنيه مع دعم قبل الشراء عندما تحتاج.'
            : 'Coffee machines, appliances, care products, and spare parts — clear EGP pricing with support before you buy.',
        desktopImage: hero?.isActive && hero.image ? hero.image : '',
        mobileImage: hero?.isActive && hero.image ? hero.image : '',
        buttonLabel: ar ? 'تسوق المنتجات' : 'Shop products',
        buttonUrl: '/products',
        badge: ar ? 'متجر موثوق' : 'Trusted store',
        isActive: true,
      },
      {
        id: 'fb-coffee',
        title: ar ? 'قهوة منزلية باحتراف' : 'Home coffee done right',
        subtitle:
          ar
            ? 'اكتشف ماكينات أسبريسو وكبسولات وحلولا عملية لمطبخك.'
            : 'Espresso and capsule setups plus practical picks for Egyptian kitchens.',
        desktopImage: '',
        mobileImage: '',
        buttonLabel: ar ? 'تصفّح ماكينات القهوة' : 'Browse coffee machines',
        buttonUrl: '/products?category=coffee-machines',
        badge: ar ? 'قهوة' : 'Coffee',
        isActive: true,
      },
    ],
    [ar, hero?.image, hero?.isActive],
  );

  const cmsSlides = useMemo(() => heroSlides.filter((s) => s.isActive !== false), [heroSlides]);
  const slides = cmsSlides.length > 0 ? cmsSlides : fallbackSlides;
  const slideCount = slides.length;

  const [current, setCurrent] = useState(0);
  const [pauseHover, setPauseHover] = useState(false);

  const go = useCallback(
    (dir: -1 | 1) => {
      setCurrent((c) => (c + dir + slideCount) % slideCount);
    },
    [slideCount],
  );

  useEffect(() => {
    if (slideCount < 2 || pauseHover) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setCurrent((c) => (c + 1) % slideCount);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [slideCount, pauseHover, current]);

  useEffect(() => {
    if (current >= slideCount) setCurrent(0);
  }, [current, slideCount]);

  const promoEnabled = Boolean(promo?.isActive && (promo.title || promo.image));

  const safeSlideIndex = slideCount > 0 ? Math.min(current, slideCount - 1) : 0;
  const mobileSlide = slides[safeSlideIndex];

  return (
    <section
      className="relative w-full overflow-hidden border-b border-store-divider bg-store-navy text-white"
      onMouseEnter={() => setPauseHover(true)}
      onMouseLeave={() => setPauseHover(false)}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-store-navy via-[#152a40] to-[#0a1520]" aria-hidden />

      {/* Mobile: dedicated stacked hero — avoids zero-height absolute carousel on small viewports */}
      {mobileSlide ? (
        <div className="relative z-[2] md:hidden">
          <div className="container-main flex min-h-[min(72vh,560px)] flex-col gap-5 px-4 pb-28 pt-10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-store-wood/95">
                {mobileSlide.badge?.trim() || 'IM ZONE'}
              </p>
              <h1 className="font-display mt-2 text-[1.65rem] font-semibold leading-[1.08] tracking-tight">
                {mobileSlide.title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/88">{mobileSlide.subtitle}</p>
              <div className="mt-5 flex w-full flex-col gap-2.5">
                <Link
                  href={safeHref(mobileSlide.buttonUrl, '/products')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white bg-white px-4 py-3 text-sm font-semibold text-store-navy active:scale-[0.99]"
                >
                  {mobileSlide.buttonLabel?.trim() || (ar ? 'تسوق الآن' : 'Shop now')}
                  <ArrowRight size={16} className="rtl:rotate-180" />
                </Link>
                <Link
                  href={safeHref(mobileSlide.midLink?.href, '/products?category=coffee-machines')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/35 bg-white/5 px-4 py-3 text-sm font-semibold text-white active:scale-[0.99]"
                >
                  {mobileSlide.midLink ? (ar ? mobileSlide.midLink.labelAr : mobileSlide.midLink.labelEn) : (ar ? 'تصفّح ماكينات القهوة' : 'Browse coffee machines')}
                  <ArrowRight size={16} className="rtl:rotate-180" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#A67C52]/55 bg-black/35 px-4 py-3 text-sm font-semibold text-white active:scale-[0.99]"
                >
                  {ar ? 'تواصل مع الدعم' : 'Contact support'}
                  <ArrowRight size={16} className="rtl:rotate-180" />
                </Link>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 pt-3 text-[11px] font-medium text-white/75">
                <span>{ar ? 'دفع عند الاستلام حيث يتوفر' : 'Cash on delivery where available'}</span>
                <span className="text-white/40">·</span>
                <span>{ar ? 'أسعار بالجنيه' : 'EGP pricing'}</span>
              </div>
            </div>
            <div className="relative w-full shrink-0 pb-2">
              <HeroCascadeVisual
                slide={mobileSlide}
                slideIndex={safeSlideIndex}
                featuredUrls={featuredUrls}
                poolUrls={poolUrls}
                active
              />
            </div>
            {promoEnabled && promo && (
              <Link
                href={safeHref(promo.url, '/products')}
                className="flex items-center gap-3 rounded-xl border border-white/20 bg-black/35 p-3 text-start"
              >
                {promo.image && (
                  <SafeImage src={promo.image} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-white/20 object-cover" loading="lazy" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{promo.title}</p>
                  <p className="line-clamp-2 text-xs text-white/70">{promo.subtitle}</p>
                </div>
              </Link>
            )}
            {slideCount > 1 && (
              <div className="mt-auto flex flex-col items-center gap-3 border-t border-white/10 pt-4">
                <div className="flex w-full max-w-xs gap-2">
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    className="flex-1 rounded-xl border border-white/25 bg-black/35 py-2.5 text-sm font-semibold text-white"
                  >
                    {ar ? 'السابق' : 'Prev'}
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    className="flex-1 rounded-xl border border-white/25 bg-black/35 py-2.5 text-sm font-semibold text-white"
                  >
                    {ar ? 'التالي' : 'Next'}
                  </button>
                </div>
                <div className="flex gap-2">
                  {slides.map((s, i) => (
                    <button
                      key={`m-dot-${s.id}-${i}`}
                      type="button"
                      onClick={() => setCurrent(i)}
                      className={`h-2 rounded-full border border-white/40 transition-all ${
                        i === current ? 'w-8 bg-store-wood' : 'w-2 bg-white/35'
                      }`}
                      aria-label={`Slide ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <div className="relative hidden w-full md:min-h-[min(82vh,760px)] md:block md:h-auto md:max-h-none">
        {slides.map((s, i) => {
          const active = i === current;
          return (
            <div
              key={`${s.id}-${i}`}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                active ? 'z-[1] opacity-100' : 'pointer-events-none z-0 opacity-0'
              }`}
            >
              <div className="container-main relative z-[2] flex h-full max-md:min-h-0 flex-col gap-8 px-4 pb-40 pt-14 max-md:gap-10 md:h-full md:min-h-[inherit] md:flex-row md:items-center md:gap-10 md:pb-24 md:pt-16 lg:gap-14 lg:pt-20">
                <div
                  className={`flex max-w-xl flex-1 flex-col justify-center transition-all duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:max-w-[46%] ${
                    active ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-store-wood/95">
                    {s.badge?.trim() || 'IM ZONE'}
                  </p>
                  <h1 className={`font-display mt-3 text-[2.15rem] font-semibold leading-[1.03] tracking-tight md:text-5xl lg:text-[52px] ${active ? 'animate-reveal-up' : ''}`}>
                    {s.title}
                  </h1>
                  <p className={`mt-3 text-sm leading-relaxed text-white/85 md:mt-4 md:text-lg ${active ? 'animate-fade-up-delay' : ''}`}>{s.subtitle}</p>
                  <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-2 md:mt-8 md:gap-3">
                    <Link
                      href={safeHref(s.buttonUrl, '/products')}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white bg-white px-5 py-2.5 text-sm font-semibold text-store-navy transition hover:bg-ivory-50 active:scale-[0.98] sm:w-auto md:px-6 md:py-3"
                    >
                      {s.buttonLabel?.trim() || (ar ? 'تسوق الآن' : 'Shop now')}
                      <ArrowRight size={16} className="rtl:rotate-180" />
                    </Link>
                    <Link
                      href={safeHref(s.midLink?.href, '/products?category=coffee-machines')}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/35 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-[#A67C52]/45 hover:bg-white/10 active:scale-[0.98] sm:w-auto md:px-6 md:py-3"
                    >
                      {s.midLink ? (ar ? s.midLink.labelAr : s.midLink.labelEn) : (ar ? 'تصفّح ماكينات القهوة' : 'Browse coffee machines')}
                      <ArrowRight size={16} className="rtl:rotate-180" />
                    </Link>
                    <Link
                      href="/contact"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#A67C52]/55 bg-transparent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black/35 active:scale-[0.98] sm:w-auto md:px-6 md:py-3"
                    >
                      {ar ? 'تواصل مع الدعم' : 'Contact support'}
                      <ArrowRight size={16} className="rtl:rotate-180" />
                    </Link>
                  </div>
                </div>

                <div
                  className={`relative flex flex-1 flex-col justify-center transition-all duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:max-w-[52%] ${
                    active ? 'translate-x-0 opacity-100 rtl:translate-x-0' : 'translate-x-4 opacity-0 rtl:-translate-x-4 md:translate-x-5 md:rtl:-translate-x-5'
                  }`}
                >
                  <HeroCascadeVisual
                    slide={s}
                    slideIndex={i}
                    featuredUrls={featuredUrls}
                    poolUrls={poolUrls}
                    active={active}
                  />
                </div>
              </div>
            </div>
          );
        })}

        {slideCount > 1 && (
          <div className="absolute inset-x-0 bottom-0 z-[3] pb-3 md:pb-4">
            <div className="mx-auto mb-2 h-1 max-w-screen-sm overflow-hidden rounded-full bg-white/15 px-4 md:mb-3">
              <div
                key={current}
                className={`h-full origin-left rounded-full bg-store-wood animate-hero-progress rtl:origin-right ${pauseHover ? '[animation-play-state:paused]' : ''}`}
                style={{ animationDuration: `${ROTATE_MS}ms` }}
              />
            </div>
            <div className="flex items-center justify-center gap-2 px-4 md:gap-3">
              <button
                type="button"
                onClick={() => go(-1)}
                className="rounded-xl border border-white/25 bg-black/40 p-2 text-white transition hover:bg-black/55 md:p-3"
                aria-label="Previous"
              >
                <ChevronLeft size={22} className="rtl:rotate-180" />
              </button>
              <div className="flex gap-2">
                {slides.map((s, i) => (
                  <button
                    key={`dot-${s.id}-${i}`}
                    type="button"
                    onClick={() => setCurrent(i)}
                    className={`h-2 rounded-full border border-white/40 transition-all ${
                      i === current ? 'w-10 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                    }`}
                    aria-label={`Slide ${i + 1}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => go(1)}
                className="rounded-xl border border-white/25 bg-black/40 p-2 text-white transition hover:bg-black/55 md:p-3"
                aria-label="Next"
              >
                <ChevronRight size={22} className="rtl:rotate-180" />
              </button>
            </div>
          </div>
        )}

        {promoEnabled && (
          <Link
            href={safeHref(promo?.url, '/products')}
            className="absolute end-4 top-4 z-[3] hidden max-w-xs rounded-xl border border-white/20 bg-black/50 p-3 transition hover:border-store-wood/50 md:flex md:items-center md:gap-3"
          >
            {promo?.image && (
              <SafeImage src={promo.image} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-white/20 object-cover" loading="lazy" />
            )}
            <div className="min-w-0 text-start">
              <p className="truncate text-sm font-semibold text-white">{promo?.title}</p>
              <p className="line-clamp-2 text-xs text-white/70">{promo?.subtitle}</p>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}
