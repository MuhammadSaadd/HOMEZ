'use client';

import { useLanguage } from '@/context/LanguageContext';

export default function BrandStoryQuote() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="store-section imzone-paper-texture border-b border-store-divider py-11 md:py-14">
      <div className="container-main">
        <div className="grid gap-8 rounded-2xl border border-store-divider bg-white p-6 shadow-sm md:grid-cols-[1fr_minmax(0,340px)] md:items-center md:gap-10 md:p-10">
          <div className="animate-reveal-up">
            <p className="section-eyebrow mb-3 text-store-navy">IM ZONE</p>
            <blockquote className="font-display text-xl font-semibold leading-snug text-store-navy md:text-2xl md:leading-snug">
              {ar ? '«اختيارات أساسية لبيوت تتوقع الأفضل.»' : '“Selected essentials for homes that expect more.”'}
            </blockquote>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-store-ink md:text-[15px]">
              {ar
                ? 'من روتين القهوة إلى الأجهزة اليومية وقطع الغيار، تقدم IM ZONE جودة عملية لكل بيت مصري.'
                : 'From coffee rituals to daily appliances and aftercare, IM ZONE brings practical quality into everyday Egyptian homes.'}
            </p>
          </div>
          <div
            className="relative min-h-[180px] overflow-hidden rounded-xl border border-store-divider bg-gradient-to-br from-store-navy via-[#12263a] to-[#0a1520] md:min-h-[220px]"
            aria-hidden
          >
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage: `linear-gradient(135deg, transparent 40%, rgba(201, 162, 107, 0.25) 100%),
                  repeating-linear-gradient(-12deg, transparent, transparent 12px, rgba(255,255,255,0.03) 12px, rgba(255,255,255,0.03) 13px)`,
              }}
            />
            <div className="absolute inset-0 flex flex-col justify-end p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood/90">Since 2026</p>
              <p className="mt-1 font-display text-sm font-medium text-white/90">
                {ar ? 'تجربة تسوق منظمة — وضوح في السعر والقسم.' : 'Structured retail — clear pricing and departments.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
