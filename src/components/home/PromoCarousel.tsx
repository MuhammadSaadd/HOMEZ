'use client';

import { getImageProps } from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { HomexSymbol } from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';
import { ORDERING_ENABLED } from '@/lib/sitePublic';
import { normalizeBannerHref, type PublicBanner } from '@/lib/banners';
import { isOptimizableImageUrl } from '@/lib/imageHosts';

const AUTOPLAY_MS = 6500;

/** Art-directed banner image: dedicated mobile artwork when provided, otherwise the desktop artwork uncropped. */
function BannerPicture({ banner, alt, priority }: { banner: PublicBanner; alt: string; priority: boolean }) {
  const optimize = isOptimizableImageUrl(banner.desktop_image);
  const common = { alt, sizes: '100vw', quality: 80, unoptimized: !optimize, priority, loading: priority ? undefined : ('lazy' as const) };
  const desktop = getImageProps({ ...common, src: banner.desktop_image, width: 2400, height: 900 }).props;
  const mobile = banner.mobile_image
    ? getImageProps({ ...common, src: banner.mobile_image, width: 1200, height: 1500 }).props
    : null;
  return (
    <picture>
      {mobile ? <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes="100vw" /> : null}
      <source media="(min-width: 768px)" srcSet={desktop.srcSet} sizes="100vw" />
      {/* eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element */}
      <img
        {...desktop}
        width={undefined}
        height={undefined}
        className={`h-full w-full ${mobile ? 'object-cover' : 'object-contain md:object-cover'}`}
        draggable={false}
      />
    </picture>
  );
}

/** Shown when no promotional artwork is live: brand introduction, no prices or promotions. */
function BrandSlide({ ar }: { ar: boolean }) {
  return (
    <div className="relative flex h-full min-h-[300px] w-full items-center overflow-hidden bg-store-navy text-white md:min-h-[380px]">
      <HomexSymbol className="pointer-events-none absolute -bottom-6 h-[120%] w-auto text-homex-terracotta opacity-[0.12] ltr:-right-10 rtl:-left-10 md:opacity-20" />
      <div className="relative z-[1] mx-auto w-full max-w-[1280px] px-6 py-8 md:px-14">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-homex-terracotta-soft md:text-sm">
          {ar ? 'أجهزة منزلية في مصر' : 'Home appliances in Egypt'}
        </p>
        <p className="mt-3 max-w-xl text-2xl font-extrabold leading-tight tracking-tight md:text-4xl">
          {ar ? 'ماكينات قهوة وأجهزة مطبخ ومنتجات عناية شخصية' : 'Coffee machines, kitchen appliances and personal care'}
        </p>
        <p className="mt-3 max-w-lg text-sm text-white/80 md:text-base">
          {ORDERING_ENABLED
            ? (ar ? 'أسعار واضحة بالجنيه المصري والدفع عند الاستلام.' : 'Clear EGP prices and cash on delivery.')
            : (ar ? 'تفاصيل بالعربية والإنجليزية وأسعار بالجنيه المصري.' : 'Bilingual details and EGP prices.')}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/products" className="btn-accent px-6">{ar ? 'تسوق المنتجات' : 'Shop products'}</Link>
          <Link
            href="/categories"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/30 px-6 text-sm font-semibold text-white hover:border-white/60 hover:bg-white/[0.06]"
          >
            {ar ? 'تصفح الأقسام' : 'Browse categories'}
          </Link>
        </div>
      </div>
    </div>
  );
}

function slideText(banner: PublicBanner, ar: boolean) {
  const title = (ar ? banner.title_ar : banner.title_en) || banner.title_en || banner.title_ar;
  const subtitle = (ar ? banner.subtitle_ar : banner.subtitle_en) || banner.subtitle_en || banner.subtitle_ar;
  const cta = (ar ? banner.cta_label_ar : banner.cta_label_en) || banner.cta_label_en || banner.cta_label_ar;
  const href = normalizeBannerHref(banner.cta_href || '') || '';
  return { title, subtitle, cta, href, hasText: Boolean(title || subtitle || (cta && href)) };
}

function BannerSlide({ banner, ar, priority }: { banner: PublicBanner; ar: boolean; priority: boolean }) {
  const { title, subtitle, cta, href, hasText } = slideText(banner, ar);
  const image = <BannerPicture banner={banner} alt={title || (ar ? 'عرض homeX' : 'homeX promotion')} priority={priority} />;
  return (
    <div className="relative h-full w-full bg-[#F4F1EC]">
      {href && !cta ? (
        <Link href={href} className="block h-full w-full" aria-label={title || (ar ? 'عرض المزيد' : 'View more')}>{image}</Link>
      ) : image}
      {hasText ? (
        <div className="pointer-events-none absolute inset-y-0 hidden w-[52%] items-center bg-gradient-to-r from-black/55 via-black/20 to-transparent p-12 ltr:left-0 rtl:right-0 rtl:bg-gradient-to-l md:flex">
          <div className="max-w-md text-white">
            {title ? <p className="text-3xl font-extrabold leading-tight drop-shadow lg:text-4xl">{title}</p> : null}
            {subtitle ? <p className="mt-3 line-clamp-3 text-base text-white/90">{subtitle}</p> : null}
            {cta && href ? (
              <Link href={href} className="btn-accent pointer-events-auto mt-6 px-5">{cta}</Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Homepage promotional carousel (owner-managed banners). Arrows, swipe, dots, keyboard; autoplay pauses on hover,
 * focus, touch and when the tab is hidden, and is off under reduced motion. Only the first image loads eagerly.
 */
export default function PromoCarousel({ banners }: { banners: PublicBanner[] }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const slides = banners.length ? banners : null;
  const count = slides ? slides.length : 1;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const anyMobileArt = Boolean(slides?.some((b) => b.mobile_image));
  const active = slides?.[index];
  const caption = active ? slideText(active, ar) : null;

  // Off-screen slides must not be reachable by keyboard or screen readers.
  useEffect(() => {
    slideRefs.current.forEach((el, i) => {
      if (!el) return;
      if (i === index) el.removeAttribute('inert');
      else el.setAttribute('inert', '');
    });
  }, [index, count]);

  const go = useCallback((n: number) => setIndex(((n % count) + count) % count), [count]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [count, paused, reduced]);

  // In RTL the track runs right-to-left, so "next" moves the opposite way on screen.
  const dir = ar ? 1 : -1;

  return (
    <section
      className="relative bg-white"
      aria-roledescription="carousel"
      aria-label={ar ? 'عروض homeX' : 'homeX highlights'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + (ar ? -1 : 1));
        if (e.key === 'ArrowLeft') go(index + (ar ? 1 : -1));
      }}
    >
      <div
        className={`relative mx-auto max-w-[1600px] overflow-hidden ${slides ? `${anyMobileArt ? 'aspect-[4/5]' : 'aspect-[16/6]'} md:aspect-[16/6]` : ''}`}
        onTouchStart={(e) => {
          setPaused(true);
          touch.current = { x: e.touches[0]?.clientX ?? 0, y: e.touches[0]?.clientY ?? 0 };
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s || count < 2) return;
          const dx = (e.changedTouches[0]?.clientX ?? s.x) - s.x;
          const dy = (e.changedTouches[0]?.clientY ?? s.y) - s.y;
          if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
          go(index + ((dx < 0) !== ar ? 1 : -1));
        }}
      >
        <div
          className={`flex h-full ${reduced ? '' : 'transition-transform duration-500 ease-out'}`}
          style={{ transform: `translateX(${dir * index * 100}%)` }}
        >
          {slides
            ? slides.map((b, i) => (
                <div
                  key={b.id}
                  ref={(el) => {
                    slideRefs.current[i] = el;
                  }}
                  className="h-full w-full shrink-0"
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} / ${count}`}
                  aria-hidden={i !== index}
                >
                  <BannerSlide banner={b} ar={ar} priority={i === 0} />
                </div>
              ))
            : (
                <div className="h-full w-full shrink-0" role="group" aria-roledescription="slide" aria-label="1 / 1">
                  <BrandSlide ar={ar} />
                </div>
              )}
        </div>

        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              className="absolute start-2 top-1/2 z-[2] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-store-navy shadow-md transition hover:bg-white sm:flex md:start-4"
              aria-label={ar ? 'الشريحة السابقة' : 'Previous slide'}
            >
              <ChevronLeft size={20} className="rtl:rotate-180" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              className="absolute end-2 top-1/2 z-[2] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-store-navy shadow-md transition hover:bg-white sm:flex md:end-4"
              aria-label={ar ? 'الشريحة التالية' : 'Next slide'}
            >
              <ChevronRight size={20} className="rtl:rotate-180" aria-hidden />
            </button>
            <div className="absolute inset-x-0 bottom-2.5 z-[2] flex justify-center gap-1.5 md:bottom-4">
              {Array.from({ length: count }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  className="flex h-6 w-6 items-center justify-center"
                  aria-label={ar ? `الشريحة ${i + 1}` : `Slide ${i + 1}`}
                  aria-current={i === index ? 'true' : undefined}
                >
                  <span className={`block h-1.5 rounded-full shadow-sm transition-all ${i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/60'}`} />
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {caption?.hasText ? (
        <div className="border-b border-store-divider bg-white px-4 py-3 md:hidden" aria-live="polite">
          {caption.title ? <p className="text-base font-bold leading-snug text-store-navy">{caption.title}</p> : null}
          {caption.subtitle ? <p className="mt-0.5 line-clamp-2 text-sm text-store-muted">{caption.subtitle}</p> : null}
          {caption.cta && caption.href ? (
            <Link href={caption.href} className="btn-accent mt-2 min-h-[40px] px-4 text-sm">{caption.cta}</Link>
          ) : null}
        </div>
      ) : null}

      {/* Lightweight brand introduction (also the page heading). */}
      <div className="border-b border-store-divider bg-white">
        <div className="container-main flex flex-col gap-1 py-4 md:flex-row md:items-baseline md:gap-4 md:py-5">
          <h1 className="font-display text-lg font-bold tracking-tight text-store-navy md:text-xl">
            homeX — {ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}
          </h1>
          <p className="text-sm text-store-muted">
            {ar
              ? 'أجهزة منزلية وماكينات قهوة ومنتجات عناية شخصية في مصر، بأسعار بالجنيه المصري.'
              : 'Home appliances, coffee machines and personal care in Egypt, priced in EGP.'}
          </p>
        </div>
      </div>
    </section>
  );
}
