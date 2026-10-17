'use client';

import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';

interface ProductRailProps {
  title: string;
  titleAr?: string;
  subtitle?: string;
  subtitleAr?: string;
  products: Product[];
  tone?: 'white' | 'ivory';
  viewAllHref?: string;
  sectionClassName?: string;
  emptyHintEn?: string;
  emptyHintAr?: string;
  /** First rail above the fold can eager-load hero images; below-fold rails stay lazy. */
  imageLoading?: 'eager' | 'lazy';
}

const SCROLL_AMOUNT = 280;
const AUTO_SCROLL_MS = 3600;

export default function ProductRail({
  title,
  titleAr,
  subtitle,
  subtitleAr,
  products,
  tone = 'white',
  viewAllHref = '/products',
  sectionClassName = '',
  emptyHintEn,
  emptyHintAr,
  imageLoading = 'lazy',
}: ProductRailProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const displayTitle = ar && titleAr ? titleAr : title;
  const displaySubtitle = ar && subtitleAr ? subtitleAr : subtitle;
  const emptyHint = ar && emptyHintAr ? emptyHintAr : emptyHintEn;

  const isEmpty = products.length === 0;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [autoReady, setAutoReady] = useState(false);

  const scrollDir = useCallback((dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const delta = dir * SCROLL_AMOUNT * (typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? -1 : 1);
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 4) {
      setAutoReady(false);
      return;
    }
    setAutoReady(true);
  }, [products.length]);

  useEffect(() => {
    if (!autoReady || paused || products.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = scrollerRef.current;
    if (!el) return;

    const id = window.setInterval(() => {
      const max = el.scrollWidth - el.clientWidth - 2;
      if (max <= 0) return;
      const step = Math.min(max - el.scrollLeft, SCROLL_AMOUNT);
      if (el.scrollLeft >= max - 4 || step <= 0) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    }, AUTO_SCROLL_MS);

    return () => window.clearInterval(id);
  }, [autoReady, paused, products.length]);

  return (
    <section
      className={`section-shell store-section store-y border-b border-store-divider ${
        tone === 'ivory' ? 'imzone-paper-texture retail-merch-panel' : 'bg-white'
      } ${sectionClassName}`.trim()}
    >
      <div className="container-main">
        <div className="section-header mb-6 flex flex-col gap-4 border-b border-store-divider/90 pb-6 sm:flex-row sm:items-end sm:justify-between md:mb-7">
          <div className="min-w-0">
            <p className="section-kicker text-store-wood">IM ZONE</p>
            <h2 className="section-heading mt-0.5 text-store-navy">{displayTitle}</h2>
            {displaySubtitle && <p className="section-subheading mt-1 max-w-xl">{displaySubtitle}</p>}
          </div>
          {!isEmpty && (
            <Link
              href={viewAllHref}
              className="inline-flex shrink-0 items-center gap-1.5 self-start text-sm font-semibold text-store-navy transition-colors duration-200 hover:text-store-wood sm:self-auto"
            >
              {ar ? 'عرض الكل' : 'View all'}
              <ArrowRight size={15} className="rtl:rotate-180" />
            </Link>
          )}
        </div>

        {isEmpty ? (
          emptyHint ? (
            <div className="retail-panel border border-dashed border-store-divider bg-ivory-50 px-6 py-12 text-center">
              <p className="mx-auto max-w-md text-sm font-medium leading-relaxed text-gray-600">{emptyHint}</p>
              <Link
                href="/products"
                className="mt-5 inline-flex text-sm font-semibold text-store-navy transition-colors hover:text-store-wood hover:underline"
              >
                {ar ? 'تصفح المنتجات' : 'Browse products'}
              </Link>
            </div>
          ) : null
        ) : (
          <div
            className="relative -mx-2 md:-mx-0"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {products.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollDir(-1)}
                  className="absolute start-0 top-1/2 z-[2] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-store-divider bg-white shadow-md transition hover:border-store-wood/50 hover:bg-ivory-50 md:flex"
                  aria-label={ar ? 'السابق' : 'Previous'}
                >
                  <ChevronLeft size={22} className="text-store-navy rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollDir(1)}
                  className="absolute end-0 top-1/2 z-[2] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-store-divider bg-white shadow-md transition hover:border-store-wood/50 hover:bg-ivory-50 md:flex"
                  aria-label={ar ? 'التالي' : 'Next'}
                >
                  <ChevronRight size={22} className="text-store-navy rtl:rotate-180" />
                </button>
              </>
            )}
            <div
              ref={scrollerRef}
              className="-mx-2 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain scroll-smooth px-6 pb-2 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] md:mx-0 md:gap-4 md:px-10 md:pb-3 [&::-webkit-scrollbar]:hidden"
              style={{ scrollPaddingInline: '1.25rem' }}
            >
              {products.map((product) => (
                <div
                  key={product.id}
                  className="w-[min(calc(100vw-4.5rem),268px)] shrink-0 snap-start sm:w-[248px] md:w-[260px]"
                >
                  <ProductCard product={product} railContext imageLoading={imageLoading} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
