'use client';

import { Award, Banknote, Truck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

/** Storefront strip: COD + delivery + warranty only (no online/card payment messaging). */
export default function TrustBadges() {
  const { language, t } = useLanguage();
  const badges = [
    { icon: Banknote, title: language === 'ar' ? 'الدفع عند الاستلام متاح' : 'Cash on delivery available', sub: language === 'ar' ? 'بدون دفع مقدم' : 'No upfront payment' },
    {
      icon: Truck,
      title: language === 'ar' ? 'توصيل داخل مصر' : 'Delivery across Egypt',
      sub: language === 'ar' ? 'عادة خلال 2-4 أيام عمل' : 'Usually within 2-4 business days',
    },
    {
      icon: Award,
      title: language === 'ar' ? 'دعم قبل وبعد الشراء' : 'Support before and after purchase',
      sub: language === 'ar' ? 'ومنتجات بضمان حسب السياسة' : 'Plus warranty-backed eligible products',
    },
  ];

  return (
    <section className="border-y border-gray-200 bg-white py-5">
      <div className="container-main grid grid-cols-2 gap-3 lg:grid-cols-3">
        {badges.map(({ icon: Icon, title, sub }) => (
          <div key={title} className="flex items-center gap-3 rounded-lg p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Icon size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900">{title}</p>
              <p className="hidden text-xs text-gray-500 sm:block">{sub}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
