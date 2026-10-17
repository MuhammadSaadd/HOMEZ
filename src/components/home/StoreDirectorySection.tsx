'use client';

import Link from 'next/link';
import { Category } from '@/types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  categories: Category[];
  subMap: Map<string, Category[]>;
}

export default function StoreDirectorySection({ categories, subMap }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  if (categories.length === 0) return null;

  return (
    <section className="store-section border-b border-store-divider bg-white py-11 md:py-14">
      <div className="container-main">
        <div className="mb-6 border-b border-store-divider/80 pb-5">
          <p className="section-eyebrow mb-1">{ar ? 'التصفح' : 'Browse'}</p>
          <h2 className="section-heading">{ar ? 'دليل المتجر' : 'Store directory'}</h2>
          <p className="section-subheading mt-1">
            {ar ? 'روابط مباشرة إلى الأقسام والفروع من قاعدة البيانات.' : 'Direct links to departments and sub-departments from your catalog.'}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {categories.map((main) => {
            const subs = subMap.get(main.slug) ?? [];
            return (
              <div key={main.id} className="rounded-xl border border-store-divider bg-ivory-50 p-4 shadow-sm">
                <Link
                  href={`/products?category=${main.slug}`}
                  className="font-display text-sm font-semibold text-store-navy hover:text-store-wood hover:underline"
                >
                  {ar ? main.nameAr : main.name}
                </Link>
                {subs.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-store-divider/80 pt-2">
                    {subs.map((sub) => (
                      <li key={sub.slug}>
                        <Link
                          href={`/products?category=${sub.slug}`}
                          className="text-[12px] text-store-muted hover:text-store-ink hover:underline"
                        >
                          {ar ? sub.nameAr : sub.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-8 text-center">
          <Link href="/categories" className="text-sm font-semibold text-store-wood hover:underline">
            {ar ? 'كل الأقسام' : 'Full category index'}
          </Link>
        </div>
      </div>
    </section>
  );
}
