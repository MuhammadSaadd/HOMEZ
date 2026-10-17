'use client';

import Link from 'next/link';
import { CreditCard } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

const defaultBadges = ['ValU', 'Meeza', 'Bank Cards', 'Paymob'];

interface InstallmentOffersProps {
  data?: { title: string; subtitle: string; badges: string[] };
}

export default function InstallmentOffers({ data }: InstallmentOffersProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const title    = data?.title    || (ar ? 'خيارات تقسيط مرنة' : 'Flexible Installment Options');
  const subtitle = data?.subtitle || (ar ? 'على أجهزة مختارة مع بنوك وشركاء معتمدين' : 'On selected appliances with certified banking partners');
  const badges   = data?.badges?.length ? data.badges : defaultBadges;

  return (
    <section className="store-section border-b border-store-divider imzone-paper-texture py-11 md:py-14">
      <div className="container-main">
        <div className="flex flex-col gap-5 rounded-2xl border border-store-divider bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between md:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-store-wood/40 bg-store-navy text-store-wood">
              <CreditCard size={22} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood">{ar ? 'تقسيط' : 'Installments'}</p>
              <h2 className="font-display text-lg font-semibold text-store-navy md:text-xl">{title}</h2>
              <p className="mt-1 text-sm text-store-muted">{subtitle}</p>
            </div>
          </div>
          <Link href="/products?category=offers" className="btn-outline shrink-0 text-xs">
            {ar ? 'تصفح المنتجات المؤهلة' : 'View eligible products'}
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {badges.map((badge) => (
            <span key={badge} className="border border-store-divider bg-white px-3 py-1.5 text-xs font-bold text-store-ink">
              {badge}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
