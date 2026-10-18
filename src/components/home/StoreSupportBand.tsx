'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  installment?: { title: string; subtitle: string; badges: string[] };
}

/** Closing support band. Installment copy only appears when an admin publishes it via CMS. */
export default function StoreSupportBand({ installment }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const hasInstallment = Boolean(installment?.title?.trim() || (installment?.badges && installment.badges.length > 0));

  return (
    <section className="store-section bg-store-navy py-12 text-white md:py-14" aria-labelledby="support-title">
      <div className="container-main flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <h2 id="support-title" className="text-2xl font-bold tracking-tight md:text-3xl">
            {ar ? 'محتار بين موديلين؟' : 'Not sure which model fits?'}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-white/75">
            {ar
              ? 'أرسل لنا اسم الجهاز أو صورة واضحة له، وسنساعدك في الاختيار قبل الطلب.'
              : 'Send us the appliance name or a clear photo and we will help you choose before you order.'}
          </p>
          {hasInstallment ? (
            <p className="mt-4 border-s-2 border-homex-terracotta ps-3 text-sm text-white/85">
              {installment?.title}
              {installment?.subtitle ? ` — ${installment.subtitle}` : ''}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/contact" className="btn-accent">
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/30 px-5 text-sm font-semibold text-white transition-colors hover:border-white/60 hover:bg-white/[0.06]"
          >
            {ar ? 'تصفح المنتجات' : 'Browse products'}
          </Link>
        </div>
      </div>
    </section>
  );
}
