'use client';

import Link from 'next/link';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  products: Product[];
}

export default function NewArrivalsSection({ products }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const sorted = [...products].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const list = sorted.slice(0, 8);

  if (list.length === 0) return null;

  return (
    <section className="store-section store-y reveal-on-scroll border-b border-store-divider imzone-paper-texture">
      <div className="container-main">
        <div className="mb-6 flex items-end justify-between gap-4 border-b border-store-divider/80 pb-5">
          <div>
            <p className="section-eyebrow mb-1">{ar ? 'جديد' : 'Fresh in'}</p>
            <h2 className="section-heading">{ar ? 'وصل حديثاً' : 'New Arrivals'}</h2>
            <p className="section-subheading mt-1">
              {ar ? 'أحدث المنتجات حسب تاريخ الإضافة في الكتالوج.' : 'Latest additions to the catalog by date.'}
            </p>
          </div>
          <Link href="/products" className="rounded-lg text-sm font-semibold text-store-wood hover:underline">
            {ar ? 'الكل →' : 'View all →'}
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}
