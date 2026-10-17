'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import ProductVisual from '@/components/ui/ProductVisual';

export default function OfferTiles() {
  const { language, t } = useLanguage();

  const tiles = [
    {
      title: t('dealCoffee'),
      discount: language === 'ar' ? 'خصومات مختارة' : 'Selected savings',
      icon: 'coffee',
      href: '/products?category=coffee-machines',
    },
    {
      title: language === 'ar' ? 'قلايات هوائية' : 'Air Fryer Deals',
      discount: language === 'ar' ? 'اختيارات عائلية' : 'Family-size picks',
      icon: 'small-appliance',
      href: '/products?category=air-fryers',
    },
    {
      title: language === 'ar' ? 'أساسيات القهوة' : 'Coffee Essentials',
      discount: language === 'ar' ? 'مطاحن واكسسوارات' : 'Grinders & accessories',
      icon: 'coffee',
      href: '/products?category=coffee-grinders',
    },
    {
      title: language === 'ar' ? 'أجهزة المطبخ' : 'Kitchen Essentials',
      discount: language === 'ar' ? 'توفير واضح' : 'Clear savings',
      icon: 'blender',
      href: '/products?category=blenders',
    },
    {
      title: t('dealCare'),
      discount: language === 'ar' ? 'منتجات يومية' : 'Everyday care',
      icon: 'personal-care',
      href: '/products?category=personal-care',
    },
  ];

  return (
    <section className="store-section border-b border-store-divider bg-white py-11 md:py-14">
      <div className="container-main animate-fade-up">
        <div className="mb-6 flex items-end justify-between gap-4 border-b border-store-divider pb-4">
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood">
              {language === 'ar' ? 'عروض مختارة' : 'Featured deals'}
            </p>
            <h2 className="font-display text-xl font-semibold tracking-tight text-store-navy md:text-2xl">
              {language === 'ar' ? 'اختيارات عملية بأسعار واضحة' : 'Top picks at clear prices'}
            </h2>
          </div>
          <Link
            href="/products?category=offers"
            className="hidden shrink-0 items-center gap-1.5 text-sm font-semibold text-store-wood transition-colors hover:underline sm:flex"
          >
            {language === 'ar' ? 'كل العروض' : 'All deals'} <ArrowRight size={15} className="rtl:rotate-180" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {tiles.map((tile) => (
            <Link
              key={tile.title}
              href={tile.href}
              className="group flex flex-col overflow-hidden border border-store-divider bg-ivory-50 p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-store-wood/50 hover:shadow-md"
            >
              <div className="mb-3 min-w-0">
                <p className="font-display text-sm font-semibold leading-tight text-store-ink">{tile.title}</p>
                <span className="mt-1 inline-block border border-store-wood/30 bg-white px-2 py-0.5 text-[10px] font-bold text-store-wood">
                  {tile.discount}
                </span>
              </div>
              <ProductVisual icon={tile.icon} size="sm" className="border border-store-divider bg-[#faf9f6]" />
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-store-navy transition-colors group-hover:text-store-wood">
                {t('shopNow')} <ArrowRight size={12} className="rtl:rotate-180" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
