'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

export default function ShopMatchingEssentials() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="store-section border-b border-store-divider bg-store-navy py-11 text-white md:py-14">
      <div className="container-main">
        <div className="flex flex-col gap-6 rounded-2xl border border-white/15 bg-black/25 p-6 shadow-lg md:flex-row md:items-center md:justify-between md:p-8">
          <div className="max-w-xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood/90">IM ZONE</p>
            <h2 className="font-display mt-2 text-xl font-semibold md:text-2xl">
              {ar ? 'وفر مع المجموعات' : 'Save With Bundles'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              {ar
                ? 'حزم المجموعات قيد الإعداد. حتى ذلك الحين، ركّب أجهزتك بمستلزمات متوافقة من أقسامنا.'
                : 'Bundle offers are on the roadmap. Until then, pair appliances with compatible essentials from our departments.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/products?category=small-appliances" className="rounded-lg border border-white/25 px-4 py-2 text-xs font-semibold transition hover:border-store-wood hover:text-store-wood">
              {ar ? 'أجهزة صغيرة' : 'Small appliances'}
            </Link>
            <Link href="/products?category=coffee-machines" className="rounded-lg border border-white/25 px-4 py-2 text-xs font-semibold transition hover:border-store-wood hover:text-store-wood">
              {ar ? 'ماكينات قهوة' : 'Coffee machines'}
            </Link>
            <Link href="/products?category=spare-parts" className="rounded-lg border border-white/25 px-4 py-2 text-xs font-semibold transition hover:border-store-wood hover:text-store-wood">
              {ar ? 'قطع غيار' : 'Spare parts'}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
