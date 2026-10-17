'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Product } from '@/types';
import ProductCard from '@/components/ui/ProductCard';
import { useLanguage } from '@/context/LanguageContext';
import { getOnSaleProducts } from '@/lib/storefront';

interface OffersSectionProps {
  products: Product[];
}

export default function OffersSection({ products }: OffersSectionProps) {
  const { t } = useLanguage();
  const onSale = getOnSaleProducts(products).slice(0, 4);

  return (
    <section className="bg-gray-50 py-10 md:py-12">
      <div className="container-main">
        <div className="mb-6 rounded-lg border border-brand-200 bg-white p-5 shadow-sm md:flex md:items-center md:justify-between md:gap-6">
          <div>
            <h2 className="text-2xl font-extrabold text-gray-950">{t('offersTitle')}</h2>
            <p className="mt-1 text-sm text-gray-600">{t('offersSubtitle')}</p>
          </div>
          <Link href="/products?category=offers" className="btn-primary mt-4 md:mt-0">
            {t('viewOffers')} <ArrowRight size={16} className="rtl:rotate-180" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {onSale.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
