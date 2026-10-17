'use client';

import { useLanguage } from '@/context/LanguageContext';

export default function WhyImZone() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const points = ar
    ? [
        'أسعار واضحة بالجنيه',
        'الدفع عند الاستلام متاح',
        'منتجات بضمان',
        'دعم قبل الشراء',
        'أقسام منظمة ومختارة',
        'مصمم لاحتياجات المنزل المصري',
      ]
    : [
        'Clear prices in EGP',
        'COD available',
        'Warranty-backed products',
        'Support before purchase',
        'Curated categories',
        'Built for Egyptian households',
      ];

  return (
    <section className="border-y border-store-divider bg-ivory-50 py-8 md:py-10">
      <div className="container-main">
        <div className="border border-store-divider bg-white p-5 md:p-6">
          <h2 className="font-display text-lg font-semibold text-store-navy">
            {ar ? 'لماذا IM ZONE' : 'Why IM ZONE'}
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-store-muted md:text-sm">
            {ar
              ? 'متجر أجهزة جاد: وضوح في السعر والتوصيل والسياسات — بدون مراجعات أو عروض وهمية.'
              : 'Serious appliance retail: transparent pricing, delivery, and policies — no fake reviews or manufactured urgency.'}
          </p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {points.map((text) => (
              <li
                key={text}
                className="border border-store-divider bg-ivory-50 px-3 py-2 text-[13px] font-medium text-store-ink"
              >
                <span className="me-2 text-store-wood">▪</span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
