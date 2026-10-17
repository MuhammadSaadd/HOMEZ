'use client';

import { useLanguage } from '@/context/LanguageContext';

/** Between categories and product rails */
export default function BrandStatementBand() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section
      className="section-shell store-section border-b border-store-divider bg-gradient-to-b from-[#f2efe8] via-[#faf8f4] to-[#f7f5f0] py-8 md:py-9"
      aria-labelledby="brand-statement-heading"
    >
      <div className="container-main">
        <div className="relative retail-panel mx-auto max-w-3xl border border-store-divider/80 bg-white/75 px-5 py-6 shadow-sm md:px-8 md:py-7">
          <span className="absolute start-5 top-4 font-display text-4xl leading-none text-store-wood/25 md:start-8 md:text-5xl" aria-hidden>
            &quot;
          </span>
          <div className="relative border-s-2 border-store-wood ps-5 md:ps-6">
            <p className="section-kicker mb-2">{ar ? 'لماذا IM ZONE' : 'Why IM ZONE'}</p>
            <h2 id="brand-statement-heading" className="font-display text-lg font-semibold leading-snug tracking-tight text-store-navy md:text-xl">
              {ar ? 'جودة عملية للبيت اليومي' : 'Practical quality for everyday homes'}
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-store-ink/90 md:text-[15px]">
              {ar
                ? 'من قهوة الصباح إلى الأجهزة المنزلية وقطع الغيار، نوفر منتجات تلائم أسرتك وميزانيتك بوضوح.'
                : 'From morning coffee to home appliances and spare parts, products that suit your household and budget, priced clearly.'}
            </p>
            <p className="mt-4 border-t border-store-divider/80 pt-4 text-[12px] font-medium leading-relaxed text-store-muted md:text-[13px]">
              {ar
                ? 'أقسام واضحة. أسعار بالجنيه. ضمان 6 أشهر على المنتجات المؤهلة.'
                : 'Clear departments. EGP pricing. Six-month IM ZONE warranty on qualifying items.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
