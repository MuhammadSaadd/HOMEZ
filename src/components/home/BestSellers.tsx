'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';
import { getBestSellers } from '@/lib/storefront';

interface BestSellersProps {
  products: Product[];
}

export default function BestSellers({ products }: BestSellersProps) {
  const { t } = useLanguage();
  const bestSellers = getBestSellers(products);

  return (
    <section className="bg-white py-10 md:py-12">
      <div className="container-main">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="section-heading">{t('bestSellers')}</h2>
            <p className="mt-1 text-sm text-gray-500">{t('bestSellersSubtitle')}</p>
          </div>
          <Link href="/products" className="hidden items-center gap-1 text-sm font-bold text-brand-700 sm:flex">
            {t('products')} <ChevronRight size={16} className="rtl:rotate-180" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {bestSellers.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
