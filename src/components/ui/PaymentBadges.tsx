'use client';

import { useLanguage } from '@/context/LanguageContext';

/** Checkout-only: COD plus delivery messaging (cards not enabled on-site). */
export default function PaymentBadges() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const items = ar
    ? ['الدفع عند الاستلام', 'توصيل داخل مصر']
    : ['Cash on delivery', 'Delivery across Egypt'];

  return (
    <div className="flex flex-wrap gap-2.5">
      {items.map((label) => (
        <span
          key={label}
          className="inline-flex min-h-8 items-center rounded-md border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-emerald-900"
        >
          {label}
        </span>
      ))}
    </div>
  );
}
