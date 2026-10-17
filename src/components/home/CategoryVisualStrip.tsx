'use client';

import Link from 'next/link';
import { Bean, Coffee, HeartPulse, Sparkles, UtensilsCrossed, Wrench } from 'lucide-react';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { useLanguage } from '@/context/LanguageContext';

const ICONS = [UtensilsCrossed, Bean, Coffee, Sparkles, HeartPulse, Wrench] as const;

/** Compact retail department row — ivory ground, navy type, wood hover */
export default function CategoryVisualStrip() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="store-section border-b border-store-divider bg-[#f5f3ed] py-5 md:py-6">
      <div className="container-main">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-[13px] font-semibold tracking-tight text-store-navy md:text-[15px]">
            {ar ? 'تسوق حسب القسم' : 'Shop by department'}
          </h2>
          <Link
            href="/categories"
            className="text-[11px] font-semibold text-store-wood underline-offset-4 transition-colors hover:text-store-navy hover:underline"
          >
            {ar ? 'كل الأقسام' : 'Full index'}
          </Link>
        </div>

        <div className="flex snap-x snap-mandatory gap-0 overflow-x-auto overscroll-x-contain scroll-smooth border-y border-store-divider/50 bg-white/70 px-1 py-0.5 [-ms-overflow-style:none] [scrollbar-width:none] md:flex-wrap md:overflow-visible md:border-0 md:bg-transparent md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden">
          {RETAIL_DEPARTMENTS.map((d, i) => {
            const Icon = ICONS[i] ?? UtensilsCrossed;
            const title = ar ? d.ar : d.en;
            const sub = (ar ? d.subAr : d.subEn).slice(0, 2).join(ar ? '، ' : ', ');
            return (
              <Link
                key={d.slug}
                href={`/products?category=${d.slug}`}
                className="group flex min-w-[132px] shrink-0 snap-start items-start gap-2.5 rounded-lg border-e border-store-divider/60 py-2.5 pe-3 ps-1 transition-[transform,box-shadow,color] duration-200 last:border-e-0 hover:-translate-y-0.5 hover:shadow-md md:min-w-0 md:flex-1 md:px-2.5 md:py-2 md:hover:shadow-sm"
              >
                <span className="category-strip-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-store-divider/80 bg-[#faf9f6] text-store-wood group-hover:scale-110 group-hover:border-store-wood/50 group-hover:bg-white group-hover:text-store-navy group-hover:shadow-sm">
                  <Icon size={18} strokeWidth={1.5} aria-hidden />
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block font-display text-[12px] font-semibold leading-tight text-store-navy transition-colors duration-200 group-hover:text-store-wood md:text-[13px]">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[9px] leading-snug text-store-muted transition-colors duration-200 group-hover:text-store-ink md:text-[10px]">
                    {sub}
                  </span>
                  <span className="mt-1 block h-px w-0 bg-store-wood transition-all duration-300 ease-out group-hover:w-full" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
