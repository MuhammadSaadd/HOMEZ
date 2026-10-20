'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';
import SafeImage from '@/components/ui/SafeImage';
import { HOMEX_X_PATH } from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';
import { ORDERING_ENABLED } from '@/lib/sitePublic';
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
  /** When set, replaces the default middle CTA */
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
  /** Accepted for contract compatibility; the brand hero is static (no carousel). */
  heroSlides?: HeroSlide[];
  heroCatalogImages?: string[];
  heroImagePool?: string[];
}

/** Each arm of the X slides in from its own direction once on load (disabled under reduced motion). */
const ARMS = HOMEX_X_PATH.split('Z')
  .map((d) => d.trim())
  .filter(Boolean)
  .map((d) => `${d}Z`);
const ARM_FROM: Array<[string, string]> = [
  ['14px', '-14px'],
  ['-14px', '-14px'],
  ['-14px', '14px'],
  ['14px', '14px'],
];

/**
 * Static brand hero: renders without waiting for catalog data, so it is the stable LCP element
 * and never shifts layout. CMS promo (when active) appears as a compact link card.
 */
export default function HeroBanner({ promo }: HeroBannerProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const promoEnabled = Boolean(promo?.isActive && (promo.title || promo.image));

  return (
    <section className="relative isolate overflow-hidden bg-store-navy text-white" aria-labelledby="hero-title">
      <svg
        viewBox="0 0 100 90.2"
        aria-hidden
        focusable="false"
        className="pointer-events-none absolute top-1/2 -z-10 h-[125%] w-auto -translate-y-1/2 text-homex-terracotta opacity-[0.16] ltr:-right-[18%] rtl:-left-[18%] md:h-[78%] md:opacity-100 ltr:md:right-[6%] rtl:md:left-[6%] lg:ltr:right-[9%] lg:rtl:left-[9%]"
      >
        {ARMS.map((d, i) => (
          <path
            key={d}
            d={d}
            fill="currentColor"
            className="hx-arm"
            style={{
              ['--hx-from-x' as string]: ARM_FROM[i]?.[0] ?? '0',
              ['--hx-from-y' as string]: ARM_FROM[i]?.[1] ?? '0',
              animationDelay: `${120 + i * 70}ms`,
            }}
          />
        ))}
      </svg>

      <div className="container-main grid items-center py-10 md:min-h-[min(72vh,620px)] md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:py-20">
        <div className="max-w-xl">
          <p className="text-sm font-semibold tracking-[0.14em] text-homex-terracotta-soft">
            {ar ? 'أجهزة منزلية في مصر' : 'Home appliances in Egypt'}
          </p>
          <h1
            id="hero-title"
            className="mt-4 text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-white sm:text-6xl lg:text-[4.5rem]"
          >
            {ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}
          </h1>
          <p className="mt-5 max-w-[34rem] text-base leading-relaxed text-white/80 md:text-lg">
            {ORDERING_ENABLED
              ? (ar
                  ? 'ماكينات قهوة وأجهزة منزلية ومنتجات عناية وقطع غيار، بأسعار واضحة بالجنيه المصري، والدفع عند الاستلام.'
                  : 'Coffee machines, home appliances, personal care and spare parts, with EGP prices and cash on delivery.')
              : (ar
                  ? 'تصفح ماكينات القهوة والأجهزة المنزلية ومنتجات العناية وقطع الغيار، مع تفاصيل بالعربية والإنجليزية وأسعار بالجنيه المصري حيث تتوفر.'
                  : 'Explore coffee machines, home appliances, personal care and spare parts, with bilingual details and EGP prices where available.')}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/products" className="btn-accent px-6">
              {ar ? 'تسوق المنتجات' : 'Shop products'}
            </Link>
            <Link
              href="/categories"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/30 px-6 text-sm font-semibold text-white transition-colors hover:border-white/60 hover:bg-white/[0.06]"
            >
              {ar ? 'تصفح الأقسام' : 'Browse categories'}
            </Link>
          </div>

          {(STORE_PHONE_DISPLAY || WHATSAPP_CHAT_URL) && (
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80">
              {STORE_PHONE_DISPLAY && storePhoneHref() && (
                <li><a href={storePhoneHref()!} className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold hover:text-white" dir="ltr">{STORE_PHONE_DISPLAY}</a></li>
              )}
              {WHATSAPP_CHAT_URL && (
                <li><a href={WHATSAPP_CHAT_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold hover:text-white">{ar ? 'واتساب' : 'WhatsApp'}</a></li>
              )}
            </ul>
          )}

          {promoEnabled && promo ? (
            <Link
              href={safeHref(promo.url, '/products')}
              className="mt-8 flex max-w-md items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-3 transition-colors hover:border-homex-terracotta/60"
            >
              {promo.image ? (
                <SafeImage src={promo.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" loading="lazy" />
              ) : null}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">{promo.title}</span>
                {promo.subtitle ? <span className="line-clamp-2 block text-[13px] text-white/70">{promo.subtitle}</span> : null}
              </span>
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
