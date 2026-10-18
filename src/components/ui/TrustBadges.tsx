'use client';

import { Banknote, CircleDollarSign, HeadphonesIcon } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

/** Storefront strip limited to facts the store enforces: COD checkout, EGP prices, contact form. */
export default function TrustBadges() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const badges = [
    { icon: Banknote, title: ar ? 'الدفع عند الاستلام' : 'Cash on delivery', sub: ar ? 'بدون دفع مقدم' : 'No upfront payment' },
    { icon: CircleDollarSign, title: ar ? 'أسعار واضحة' : 'Clear prices', sub: ar ? 'كل الأسعار بالجنيه المصري' : 'Every price is in EGP' },
    { icon: HeadphonesIcon, title: ar ? 'دعم قبل الشراء وبعده' : 'Help before and after you buy', sub: ar ? 'تواصل معنا من صفحة التواصل' : 'Reach us from the contact page' },
  ];

  return (
    <section className="border-y border-store-divider bg-white py-5">
      <ul className="container-main grid gap-3 sm:grid-cols-3">
        {badges.map(({ icon: Icon, title, sub }) => (
          <li key={title} className="flex items-center gap-3 rounded-lg p-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-homex-stone text-store-navy">
              <Icon size={18} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-gray-900">{title}</span>
              <span className="block text-xs text-gray-600">{sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
