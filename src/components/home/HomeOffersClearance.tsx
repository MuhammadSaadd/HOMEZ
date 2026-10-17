'use client';

import Link from 'next/link';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  products: Product[];
}

export default function HomeOffersClearance({ products }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  if (products.length === 0) return null;

  const maxPct = products.reduce((m, p) => {
    const ref = p.marketPrice ?? p.oldPrice;
    if (!ref || ref <= p.price) return m;
    const pct = Math.round(((ref - p.price) / ref) * 100);
    return Math.max(m, pct);
  }, 0);

  const hasRealDiscounts = maxPct > 0;
  const title = hasRealDiscounts
    ? (ar ? 'تصفية وعروض' : 'Clearance Sale')
    : (ar ? 'عروض حالية' : 'Current Offers');
  const subtitle = hasRealDiscounts
    ? (ar ? `حتى ${maxPct}% على منتجات مختارة من الكتالوج` : `Up to ${maxPct}% off on selected catalog products`)
    : (ar ? 'منتجات بسعر مخفّض أو عروض مسجلة في النظام' : 'Products on offer or sale as recorded in your catalog');

  return (
    <section className="store-section store-y reveal-on-scroll border-b border-store-divider bg-white">
      <div className="container-main">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-store-divider/80 pb-5">
          <div>
            <p className="section-eyebrow mb-1">{ar ? 'عروض' : 'Offers'}</p>
            <h2 className="section-heading">{title}</h2>
            <p className="section-subheading mt-1">{subtitle}</p>
          </div>
          <Link href="/products?category=offers" className="rounded-lg text-sm font-semibold text-store-wood hover:underline">
            {ar ? 'كل العروض →' : 'All offers →'}
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4">
          {products.slice(0, 8).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}
