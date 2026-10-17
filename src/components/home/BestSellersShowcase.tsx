'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  products: Product[];
}

const AUTO_MS = 5000;

function withScrollDuplicates(items: Product[]): Product[] {
  if (items.length === 0) return [];
  if (items.length >= 4) return items;
  const out: Product[] = [];
  while (out.length < 6) {
    for (const p of items) out.push(p);
  }
  return out;
}

export default function BestSellersShowcase({ products }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(0);

  const track = useMemo(() => withScrollDuplicates(products), [products]);

  const scrollBy = useCallback((dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const delta = Math.max(240, el.clientWidth * 0.65) * dir;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  const tick = useCallback(() => {
    const el = ref.current;
    if (!el || track.length < 2) return;
    const max = el.scrollWidth - el.clientWidth - 2;
    if (max <= 4) return;
    if (el.scrollLeft >= max - 4) el.scrollTo({ left: 0, behavior: 'smooth' });
    else el.scrollBy({ left: Math.min(max - el.scrollLeft, el.clientWidth * 0.72), behavior: 'smooth' });
  }, [track.length]);

  useLayoutEffect(() => {
    setReady((r) => r + 1);
  }, [track]);

  useEffect(() => {
    if (track.length < 2 || paused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id: number | undefined;
    const raf = window.requestAnimationFrame(() => {
      id = window.setInterval(() => tick(), AUTO_MS);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (id !== undefined) window.clearInterval(id);
    };
  }, [paused, tick, track.length, ready]);

  if (products.length === 0) {
    return (
      <section className="store-section border-b border-store-divider bg-white py-11 md:py-14">
        <div className="container-main text-center">
          <p className="section-eyebrow mb-2">{ar ? 'الأكثر مبيعاً' : 'Best Sellers'}</p>
          <p className="mx-auto max-w-md text-sm text-store-muted">
            {ar ? 'سيظهر هنا المنتج الأكثر طلباً عند تفعيله في الكتالوج.' : 'Best sellers will appear when marked in your catalog.'}
          </p>
          <Link href="/products" className="mt-5 inline-block text-sm font-semibold text-store-wood hover:underline">
            {ar ? 'تصفح المنتجات' : 'Browse products'}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="store-section border-b border-store-divider bg-white py-11 md:py-14">
      <div className="container-main">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-store-divider/80 pb-5">
          <div className="animate-reveal-up max-w-2xl">
            <p className="section-eyebrow mb-1">{ar ? 'الأكثر طلباً' : 'Customer favourites'}</p>
            <h2 className="section-heading">{ar ? 'الأكثر مبيعاً' : 'Best Sellers'}</h2>
            <p className="section-subheading mt-2">
              {ar ? 'منتجات يثق بها العملاء ويعودون لشرائها.' : 'Products customers keep coming back for.'}
            </p>
          </div>
          <div className="hidden gap-2 md:flex">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              className="rounded-xl border border-store-divider bg-ivory-50 p-2.5 text-store-navy transition hover:border-store-wood"
              aria-label="Previous"
            >
              <ChevronLeft size={18} className="rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              className="rounded-xl border border-store-divider bg-ivory-50 p-2.5 text-store-navy transition hover:border-store-wood"
              aria-label="Next"
            >
              <ChevronRight size={18} className="rtl:rotate-180" />
            </button>
          </div>
        </div>
        <div
          ref={ref}
          dir="ltr"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {track.map((p, i) => (
            <div key={`bs-${p.id}-${i}`} className="w-[min(100%,288px)] shrink-0 snap-start sm:w-[300px]">
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
