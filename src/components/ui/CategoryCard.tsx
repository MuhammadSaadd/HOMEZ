'use client';

import Link from 'next/link';
import { Category } from '@/types';
import RetailIcon from '@/components/ui/RetailIcon';
import SafeImage from '@/components/ui/SafeImage';
import { useLanguage } from '@/context/LanguageContext';

interface CategoryCardProps {
  category: Category;
  imageUrl?: string;
}

export default function CategoryCard({ category, imageUrl }: CategoryCardProps) {
  const { language } = useLanguage();
  const name = language === 'ar' ? category.nameAr : category.name;

  return (
    <Link
      href={`/products?category=${category.slug}`}
      className="group flex flex-col items-center border border-store-divider bg-white px-3 py-4 text-center transition-colors hover:border-store-wood/50"
    >
      <div className="mb-2 flex h-14 w-14 items-center justify-center overflow-hidden border border-store-divider bg-ivory-50 transition-colors group-hover:bg-white">
        {imageUrl ? (
          <SafeImage src={imageUrl} alt={name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <RetailIcon name={category.icon} size={28} className="text-gray-500 transition-colors group-hover:text-brand-600" />
        )}
      </div>
      <h3 className="text-[13px] font-bold leading-tight text-gray-900 group-hover:text-brand-800">{name}</h3>
      {category.productCount > 0 && (
        <p className="mt-0.5 text-[11px] text-gray-400">{category.productCount}</p>
      )}
    </Link>
  );
}
