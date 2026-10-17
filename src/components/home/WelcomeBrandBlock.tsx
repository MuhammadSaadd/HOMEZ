'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { IM_ZONE_WARRANTY_6M } from '@/lib/brandCopy';

export default function WelcomeBrandBlock() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section id="welcome" className="store-section scroll-mt-28 border-b border-store-divider imzone-paper-texture py-11 md:py-14">
      <div className="container-main">
        <div className="rounded-2xl border border-store-divider bg-white p-6 shadow-sm md:flex md:items-stretch md:gap-8 md:p-8">
          <div className="max-w-3xl flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood">
              IM ZONE
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-store-navy md:text-3xl">
              {ar ? 'مرحباً بك في IM ZONE' : 'Welcome to IM ZONE'}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-store-ink md:text-[15px]">
              {ar
                ? 'متجر أجهزة مصري يركز على التشكيلة والوضوح: ماكينات قهوة، أجهزة صغيرة، عناية شخصية وصحية، وقطع غيار — مع دعم قبل الشراء وتجربة تسوق منظمة كمتجر كبير.'
                : 'An Egyptian appliance retailer built around assortment and clarity: coffee machines, small appliances, personal and health care, and spare parts — with pre-sales guidance and a structured store experience.'}
            </p>
            <p className="mt-4 border-s-2 border-store-wood ps-3 text-sm font-medium text-store-navy">
              {ar ? IM_ZONE_WARRANTY_6M.ar : IM_ZONE_WARRANTY_6M.en}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/products" className="btn-primary text-xs md:text-sm">
                {ar ? 'تصفح المنتجات' : 'Browse products'}
              </Link>
              <Link href="/contact" className="btn-outline text-xs md:text-sm">
                {ar ? 'تحدث مع الخبراء' : 'Talk to our team'}
              </Link>
            </div>
          </div>
          <div className="mt-6 hidden w-px shrink-0 bg-store-divider md:block" />
          <div className="mt-6 grid shrink-0 grid-cols-2 gap-3 text-center text-[11px] font-semibold text-store-muted md:mt-0 md:w-52 md:grid-cols-1 md:text-start">
            <div className="border border-store-divider bg-ivory-50 px-3 py-2">
              <p className="font-display text-lg text-store-navy">6</p>
              <p>{ar ? 'أقسام رئيسية' : 'Core departments'}</p>
            </div>
            <div className="border border-store-divider bg-ivory-50 px-3 py-2">
              <p className="font-display text-lg text-store-navy">EGP</p>
              <p>{ar ? 'تسعير واضح' : 'Clear pricing'}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
