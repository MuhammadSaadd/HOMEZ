'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Category } from '@/types';
import CategoryCard from '@/components/ui/CategoryCard';
import { useLanguage } from '@/context/LanguageContext';

interface CategoriesSectionProps {
  categories: Category[];
  categoryImageMap?: Map<string, string>;
}

export default function CategoriesSection({ categories, categoryImageMap }: CategoriesSectionProps) {
  const { language, t } = useLanguage();

  if (categories.length === 0) return null;

  return (
    <section className="store-section border-b border-store-divider imzone-paper-texture py-11 md:py-14">
      <div className="container-main">
        <div className="mb-6 flex items-center justify-between gap-4 border-b border-store-divider/80 pb-5">
          <div>
            <p className="section-eyebrow mb-1">{t('categories')}</p>
            <h2 className="section-heading">{t('shopByCategory')}</h2>
          </div>
          <Link
            href="/categories"
            className="hidden shrink-0 items-center gap-1.5 rounded-lg text-sm font-semibold text-store-wood transition-colors hover:underline sm:flex"
          >
            {language === 'ar' ? 'عرض الكل' : 'View all'}
            <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {categories.map((cat) => (
            <CategoryCard
              key={cat.id}
              category={cat}
              imageUrl={categoryImageMap?.get(cat.slug)}
            />
          ))}
        </div>

        <div className="mt-4 sm:hidden">
          <Link
            href="/categories"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-store-divider py-2.5 text-sm font-semibold text-store-navy"
          >
            {language === 'ar' ? 'عرض كل الأقسام' : 'Browse all categories'}
            <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        </div>
      </div>
    </section>
  );
}
