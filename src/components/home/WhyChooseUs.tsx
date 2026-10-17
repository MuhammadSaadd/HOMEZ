'use client';

import { Banknote, HeadphonesIcon, Shield, Tag, Truck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function WhyChooseUs() {
  const { language } = useLanguage();

  const items = language === 'ar'
    ? [
        { icon: Banknote, label: 'الدفع عند الاستلام' },
        { icon: Shield, label: 'منتجات بضمان' },
        { icon: Truck, label: 'توصيل داخل مصر' },
        { icon: HeadphonesIcon, label: 'دعم قبل الشراء' },
        { icon: Tag, label: 'أسعار واضحة بالجنيه' },
      ]
    : [
        { icon: Banknote, label: 'Cash on Delivery' },
        { icon: Shield, label: 'Warranty-backed products' },
        { icon: Truck, label: 'Delivery across Egypt' },
        { icon: HeadphonesIcon, label: 'Support before purchase' },
        { icon: Tag, label: 'Clear EGP pricing' },
      ];

  return (
    <section className="border-b border-store-divider bg-white">
      <div className="container-main">
        <div className="grid grid-cols-2 gap-px bg-store-divider sm:grid-cols-3 lg:grid-cols-5">
          {items.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-2 bg-ivory-50 px-3 py-3 text-[11px] font-semibold text-store-ink sm:text-xs lg:px-4"
            >
              <Icon size={15} className="shrink-0 text-store-wood" strokeWidth={1.75} />
              <span className="leading-snug">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
