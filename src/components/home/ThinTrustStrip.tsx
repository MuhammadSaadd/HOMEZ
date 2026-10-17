'use client';

import type { LucideIcon } from 'lucide-react';
import { Banknote, CircleDollarSign, HeadphonesIcon, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

type TrustItem = { icon: LucideIcon; label: string; href?: string };

export default function ThinTrustStrip() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const items: TrustItem[] = ar
    ? [
        { icon: Banknote, label: 'الدفع عند الاستلام' },
        { icon: ShieldCheck, label: 'ضمان على منتجات مؤهلة' },
        { icon: HeadphonesIcon, label: 'دعم قبل الشراء', href: '/contact' },
        { icon: CircleDollarSign, label: 'أسعار واضحة بالجنيه المصري' },
      ]
    : [
        { icon: Banknote, label: 'Cash on delivery' },
        { icon: ShieldCheck, label: 'Warranty on eligible items' },
        { icon: HeadphonesIcon, label: 'Support before buying', href: '/contact' },
        { icon: CircleDollarSign, label: 'Clear EGP pricing' },
      ];

  return (
    <section className="border-b border-store-divider bg-white">
      <div className="container-main">
        <div className="flex flex-nowrap items-stretch justify-between gap-0 overflow-x-auto py-2 text-[11px] font-medium text-store-ink [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:justify-center sm:gap-x-5 md:py-2.5 md:text-xs [&::-webkit-scrollbar]:hidden">
          {items.map(({ icon: Icon, label, href }) => {
            const inner = (
              <span className="flex items-center gap-1.5 whitespace-nowrap px-2 sm:px-0">
                <Icon size={13} className="shrink-0 text-store-wood" strokeWidth={1.75} aria-hidden />
                {label}
              </span>
            );
            return href ? (
              <Link key={label} href={href} className="text-store-navy hover:text-store-wood">
                {inner}
              </Link>
            ) : (
              <span key={label} className="text-store-muted">
                {inner}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
