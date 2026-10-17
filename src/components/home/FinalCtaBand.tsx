'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function FinalCtaBand() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="border-t border-store-divider bg-store-navy py-8 md:py-10">
      <div className="container-main flex flex-col items-center justify-between gap-4 border border-white/10 bg-black/10 px-5 py-6 md:flex-row md:px-8">
        <div>
          <h2 className="font-display text-lg font-semibold text-white md:text-xl">
            {ar ? 'تصفح كل المنتجات' : 'Browse all products'}
          </h2>
          <p className="mt-1 max-w-xl text-xs text-white/75 md:text-sm">
            {ar
              ? 'الكتالوج الكامل مع الفلاتر والبحث — نفس بيانات المتجر الفعلية.'
              : 'Full catalog with search and filters — live store data only.'}
          </p>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-2 border border-white bg-white px-6 py-2.5 text-sm font-semibold text-store-navy transition-colors hover:bg-ivory-50"
        >
          {ar ? 'كل المنتجات' : 'Browse all products'}
          <ArrowRight size={16} className="rtl:rotate-180" />
        </Link>
      </div>
    </section>
  );
}
