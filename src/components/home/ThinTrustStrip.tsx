'use client';

import type { LucideIcon } from 'lucide-react';
import { Banknote, CircleDollarSign, HeadphonesIcon } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

type TrustItem = { icon: LucideIcon; label: string; href?: string };

/** Only facts the storefront itself enforces: COD checkout, EGP prices, contact form. */
export default function ThinTrustStrip() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const items: TrustItem[] = ar
    ? [
        { icon: Banknote, label: 'الدفع عند الاستلام' },
        { icon: CircleDollarSign, label: 'أسعار واضحة بالجنيه المصري' },
        { icon: HeadphonesIcon, label: 'دعم قبل الشراء', href: '/contact' },
      ]
    : [
        { icon: Banknote, label: 'Cash on delivery' },
        { icon: CircleDollarSign, label: 'Clear EGP pricing' },
        { icon: HeadphonesIcon, label: 'Help before you buy', href: '/contact' },
      ];

  return (
    <section className="border-b border-store-divider bg-white" aria-label={ar ? 'مميزات الشراء' : 'Why shop here'}>
      <ul className="container-main flex flex-wrap items-center justify-center gap-x-8 gap-y-2 py-3 text-[13px] font-medium text-store-ink">
        {items.map(({ icon: Icon, label, href }) => {
          const inner = (
            <span className="flex items-center gap-2 whitespace-nowrap">
              <Icon size={16} className="shrink-0 text-homex-terracotta" strokeWidth={1.75} aria-hidden />
              {label}
            </span>
          );
          return (
            <li key={label}>
              {href ? (
                <Link href={href} className="underline-offset-4 hover:underline">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
