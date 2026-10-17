'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Product } from '@/types';
import SafeImage from '@/components/ui/SafeImage';
import RetailIcon from '@/components/ui/RetailIcon';
import { formatPrice } from '@/lib/format';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  products: Product[];
}

function MarqueeItem({ product }: { product: Product }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const name = ar && product.nameAr ? product.nameAr : product.name;
  return (
    <Link
      href={`/products/${product.id}`}
      className="group flex w-48 shrink-0 items-center gap-3 rounded-xl border border-store-divider bg-white px-3 py-2.5 shadow-sm transition-all duration-300 hover:border-store-wood/50 hover:shadow-md md:w-56"
    >
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-store-divider bg-[#faf9f6]">
        {product.imageUrl ? (
          <SafeImage
            src={product.imageUrl}
            alt=""
            className="h-full w-full object-contain p-1 transition-transform duration-500 ease-out group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <RetailIcon name={product.icon} size={28} className="text-store-muted" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold text-store-navy">{name}</p>
        <p className="font-display text-sm font-bold text-store-wood">{formatPrice(product.price, language)}</p>
      </div>
    </Link>
  );
}

function buildMarqueeSequence(products: Product[], minUnits = 14): Product[] {
  if (products.length === 0) return [];
  const base = products.slice(0, 20);
  const seq: Product[] = [];
  let guard = 0;
  while (seq.length < minUnits && guard < 30) {
    seq.push(...base);
    guard++;
  }
  return [...seq, ...seq];
}

export default function ProductMarquee({ products }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const doubled = useMemo(() => buildMarqueeSequence(products), [products]);
  if (doubled.length === 0) return null;

  return (
    <section className="store-section border-b border-store-divider bg-ivory-50 py-9 md:py-11">
      <div className="container-main mb-4 flex items-center justify-between">
        <div>
          <p className="section-eyebrow mb-0.5">{ar ? 'عرض مباشر' : 'Live showcase'}</p>
          <h2 className="section-heading text-[1.15rem] md:text-[1.5rem]">{ar ? 'عرض المتجر' : 'Store showcase'}</h2>
        </div>
        <span className="rounded-lg border border-store-divider bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-store-muted">
          {ar ? 'من الكتالوج' : 'From catalog'}
        </span>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-store-divider bg-white py-3 shadow-sm" dir="ltr">
        <div className="pointer-events-none absolute inset-y-0 start-0 z-[1] w-10 bg-gradient-to-e from-white to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 end-0 z-[1] w-10 bg-gradient-to-s from-white to-transparent" />
        <div className="animate-marquee-retail flex w-max gap-3 px-3 will-change-transform hover:[animation-play-state:paused]">
          {doubled.map((p, i) => (
            <MarqueeItem key={`${p.id}-${i}`} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}
