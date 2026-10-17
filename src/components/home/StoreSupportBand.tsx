'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { IM_ZONE_WARRANTY_6M } from '@/lib/brandCopy';

interface Props {
  installment?: { title: string; subtitle: string; badges: string[] };
}

export default function StoreSupportBand({ installment }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const warranty = ar ? IM_ZONE_WARRANTY_6M.ar : IM_ZONE_WARRANTY_6M.en;
  const hasInstallment = Boolean(installment?.title?.trim() || (installment?.badges && installment.badges.length > 0));

  return (
    <section className="store-section border-t border-store-divider bg-[#faf9f6] py-4 md:py-5">
      <div className="container-main flex flex-col gap-3 text-center text-[11px] font-medium text-store-muted md:flex-row md:flex-wrap md:items-center md:justify-center md:gap-x-8 md:text-xs">
        <span className="max-w-md leading-snug text-store-ink">{warranty}</span>
        {hasInstallment && (
          <span className="hidden text-store-divider md:inline">|</span>
        )}
        {hasInstallment && (
          <span className="text-store-ink">
            {installment?.title}
            {installment?.subtitle ? ` — ${installment.subtitle}` : ''}
          </span>
        )}
        <span className="hidden text-store-divider md:inline">|</span>
        <Link href="/contact" className="font-semibold text-store-navy hover:text-store-wood hover:underline">
          {ar ? 'خدمة العملاء' : 'Customer service'}
        </Link>
        <span className="hidden text-store-divider md:inline">|</span>
        <Link href="/products" className="font-semibold text-store-navy hover:text-store-wood hover:underline">
          {ar ? 'تصفح المنتجات' : 'Browse products'}
        </Link>
      </div>
    </section>
  );
}
