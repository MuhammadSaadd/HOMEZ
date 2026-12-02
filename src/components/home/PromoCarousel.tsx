'use client';

import { getImageProps } from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import HomexLogo from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';
import { normalizeBannerHref, type PublicBanner } from '@/lib/banners';
import { isOptimizableImageUrl } from '@/lib/imageHosts';

const AUTOPLAY_MS = 5500;
/** Secondary controls: autoplay leads. Small and translucent on phones (swipe is primary); on desktop shown only on hover/focus. */
const ARROW =
  'absolute top-1/2 z-[2] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/55 text-store-navy/80 backdrop-blur-sm transition-opacity duration-200 hover:bg-white/85 focus-visible:opacity-100 md:h-9 md:w-9 md:opacity-0 md:group-hover/hero:opacity-100 md:group-focus-within/hero:opacity-100';

/** Keep only srcset candidates up to maxW (always keeps the smallest one). */
function cap(srcSet: string | undefined, maxW: number) {
  if (!srcSet) return srcSet;
  const parts = srcSet.split(', ').filter((c, i) => i === 0 || Number(c.trim().split(' ').pop()?.replace('w', '')) <= maxW);
  return parts.join(', ');
}

/** Art-directed banner image: dedicated mobile artwork when provided, otherwise the desktop artwork uncropped. */
function BannerPicture({ banner, alt, priority }: { banner: PublicBanner; alt: string; priority: boolean }) {
  const optimize = isOptimizableImageUrl(banner.desktop_image);
  // Banners are stored as sized WebP (desktop <=2400 px, mobile <=1200 px), so they are served as uploaded: zero Vercel
  // image transformations, and the mobile art keeps its full 1080+ px detail (prices stay sharp).
  const common = { alt, sizes: '100vw', quality: 70, unoptimized: true, loading: priority ? undefined : ('lazy' as const) };
  const desktop = getImageProps({ ...common, src: banner.desktop_image, width: 2400, height: 900 }).props;
  // Mobile art is composed at 1080 x 1420 with the small price text pixel-for-pixel from the originals: serve it up to
  // 1080 px (a 3x phone shows the hero ~358 css px wide) at higher quality, so prices are never upscaled or blurred.
  const mobile = banner.mobile_image
    ? getImageProps({ ...common, quality: 88, src: banner.mobile_image, width: 1080, height: 1420 }).props
    : null;
  // Unoptimized images have no srcset: fall back to the single stored file.
  const mobileSet = cap(mobile?.srcSet, 1080) || mobile?.src;
  const desktopSet = cap(desktop.srcSet, 1920) || desktop.src;
  if (priority && optimize) {
    if (mobile && mobileSet) preload(mobile.src, { as: 'image', imageSrcSet: mobileSet, imageSizes: '100vw', media: '(max-width: 767px)', fetchPriority: 'high' });
    if (desktopSet) preload(desktop.src, { as: 'image', imageSrcSet: desktopSet, imageSizes: '100vw', media: mobile ? '(min-width: 768px)' : undefined, fetchPriority: 'high' });
  }
  return (
    <picture>
      {mobile ? <source media="(max-width: 767px)" srcSet={mobileSet} sizes="100vw" /> : null}
      <source media="(min-width: 768px)" srcSet={desktopSet} sizes="100vw" />
      {/* eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element */}
      <img
        {...desktop}
        width={undefined}
        height={undefined}
        srcSet={desktopSet}
        fetchPriority={priority ? 'high' : undefined}
        className={`h-full w-full ${mobile ? 'object-cover' : 'object-contain md:object-cover'}`}
        draggable={false}
      />
    </picture>
  );
}

/** Shown until the owner uploads campaign artwork: the brand mark and tagline with one real shopping link. No claims. */
function BrandSlide({ ar }: { ar: boolean }) {
  return (
    <div className="flex h-full min-h-[280px] w-full flex-col items-center justify-center bg-store-navy px-6 py-12 text-center text-white md:min-h-[400px]">
      <HomexLogo tone="light" className="text-5xl md:text-7xl" />
      <p className="mt-4 text-base text-white/80 md:text-lg">{ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}</p>
      <Link href="/products" className="btn-accent mt-7 px-7">{ar ? 'تسوق الآن' : 'Shop now'}</Link>
    </div>
  );
}

function slideText(banner: PublicBanner, ar: boolean) {
  const title = (ar ? banner.title_ar : banner.title_en) || banner.title_en || banner.title_ar;
  const subtitle = (ar ? banner.subtitle_ar : banner.subtitle_en) || banner.subtitle_en || banner.subtitle_ar;
  const cta = (ar ? banner.cta_label_ar : banner.cta_label_en) || banner.cta_label_en || banner.cta_label_ar;
  const href = normalizeBannerHref(banner.cta_href || '') || '';
  // A title on its own is the slide's accessible name (artwork with baked-in text); text is overlaid only with a subtitle or button label.
  return { title, subtitle, cta, href, hasText: Boolean(subtitle || (cta && href)) };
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
  // Slides whose images may load: the first one eagerly, the neighbours of the visible slide on demand.
  const [mounted, setMounted] = useState<Set<number>>(() => new Set([0]));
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
    setMounted((prev) => {
      const want = [index, (index + 1) % count, (index - 1 + count) % count];
      if (want.every((i) => prev.has(i))) return prev;
      const next = new Set(prev);
      want.forEach((i) => next.add(i));
      return next;
    });
  }, [index, count]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    // One timer per visible slide: any manual move restarts the full interval (no sudden jump right after a click).
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [count, paused, reduced, index]);

  return (
    <section
      className="group/hero container-main relative pt-3 md:pt-5"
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
        className={`relative overflow-hidden rounded-2xl bg-[#F4F1EC] shadow-[0_10px_30px_-18px_rgba(16,40,40,0.35)] ring-1 ring-black/5 ${slides ? `${anyMobileArt ? 'aspect-[54/71]' : 'aspect-[16/6]'} md:aspect-[16/6]` : ''}`}
        onTouchStart={(e) => {
          setPaused(true);
          touch.current = { x: e.touches[0]?.clientX ?? 0, y: e.touches[0]?.clientY ?? 0 };
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          setPaused(false);
          if (!s || count < 2) return;
          const dx = (e.changedTouches[0]?.clientX ?? s.x) - s.x;
          const dy = (e.changedTouches[0]?.clientY ?? s.y) - s.y;
          if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
          go(index + ((dx < 0) !== ar ? 1 : -1));
        }}
      >
        {/* Crossfade: every slide sits in the same box, so looping from the last slide to the first never rewinds. */}
        <div className="relative h-full">
          {slides
            ? slides.map((b, i) => (
                <div
                  key={b.id}
                  ref={(el) => {
                    slideRefs.current[i] = el;
                  }}
                  className={`absolute inset-0 h-full w-full ${reduced ? '' : 'transition-opacity duration-700 ease-in-out'} ${i === index ? 'z-[1] opacity-100' : 'z-0 opacity-0'}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} / ${count}`}
                  aria-hidden={i !== index}
                >
                  {mounted.has(i) ? <BannerSlide banner={b} ar={ar} priority={i === 0} /> : <div className="h-full w-full bg-[#F4F1EC]" />}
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
              className={`${ARROW} start-2 md:start-3`}
              aria-label={ar ? 'الشريحة السابقة' : 'Previous slide'}
            >
              <ChevronLeft size={16} className="rtl:rotate-180" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              className={`${ARROW} end-2 md:end-3`}
              aria-label={ar ? 'الشريحة التالية' : 'Next slide'}
            >
              <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="flex justify-center gap-1 pt-2">
          {Array.from({ length: count }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              className="flex h-6 w-6 items-center justify-center"
              aria-label={ar ? `الشريحة ${i + 1}` : `Slide ${i + 1}`}
              aria-current={i === index ? 'true' : undefined}
            >
              <span className={`block h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-store-navy' : 'w-1.5 bg-store-navy/30'}`} />
            </button>
          ))}
        </div>
      ) : null}

      {caption?.hasText ? (
        <div className="border-b border-store-divider bg-white px-4 py-3 md:hidden" aria-live="polite">
          {caption.title ? <p className="text-base font-bold leading-snug text-store-navy">{caption.title}</p> : null}
          {caption.subtitle ? <p className="mt-0.5 line-clamp-2 text-sm text-store-muted">{caption.subtitle}</p> : null}
          {caption.cta && caption.href ? (
            <Link href={caption.href} className="btn-accent mt-2 min-h-[40px] px-4 text-sm">{caption.cta}</Link>
          ) : null}
        </div>
      ) : null}

      {/* Page heading for assistive technology and search engines (the visual hero carries the brand). */}
      <h1 className="sr-only">homeX — {ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}</h1>
    </section>
  );
}
