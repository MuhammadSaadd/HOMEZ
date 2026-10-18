'use client';

import { useLanguage } from '@/context/LanguageContext';

/** Checkout-only: facts the checkout enforces (COD only, EGP totals). */
export default function PaymentBadges() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const items = ar
    ? ['الدفع عند الاستلام', 'الإجمالي بالجنيه المصري']
    : ['Cash on delivery', 'Totals in EGP'];

  return (
    <div className="flex flex-wrap gap-2.5">
      {items.map((label) => (
        <span
          key={label}
          className="inline-flex min-h-8 items-center rounded-md border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
        >
          {label}
        </span>
      ))}
    </div>
  );
}
