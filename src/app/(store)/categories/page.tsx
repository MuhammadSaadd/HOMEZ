'use client';

import Link from 'next/link';
import { Bean, Coffee, HeartPulse, Sparkles, UtensilsCrossed, Wrench } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';

const DEPT_ICONS: Record<string, typeof Coffee> = {
  'small-appliances': Sparkles,
  'coffee': Bean,
  'coffee-machines': Coffee,
  'kitchen-appliances': UtensilsCrossed,
  'personal-care': HeartPulse,
  'health-care': HeartPulse,
  'spare-parts': Wrench,
};

export default function CategoriesPage() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  // Show all retail departments
  const depts = RETAIL_DEPARTMENTS;

  return (
    <div className="min-h-screen bg-[#f5f3ed]">
      {/* Page header */}
      <div className="border-b border-store-divider bg-store-navy text-white">
        <div className="container-main py-8 md:py-10">
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-store-wood">
            {ar ? 'الأقسام' : 'Departments'}
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight md:text-3xl">
            {ar ? 'تصفح الأقسام' : 'Shop by department'}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">
            {ar
              ? 'كل قسم يفتح إلى منتجات واضحة بأسعار بالجنيه، دفع عند الاستلام، وتوصيل داخل مصر.'
              : 'Clear EGP pricing, cash on delivery, and delivery across Egypt.'}
          </p>
        </div>
      </div>

      <div className="container-main py-8 md:py-10">
        {/* Department grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {depts.map((dept) => {
            const Icon = DEPT_ICONS[dept.slug] ?? Sparkles;
            const title = ar ? dept.ar : dept.en;
            const subs = (ar ? dept.subAr : dept.subEn).slice(0, 3);
            const guidance = ar ? dept.guidanceAr : dept.guidanceEn;

            return (
              <Link
                key={dept.slug}
                href={`/products?category=${dept.slug}`}
                className="group flex flex-col rounded-xl border border-store-divider bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-store-wood/40 hover:shadow-card-hover"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-store-divider bg-store-ivory text-store-wood transition group-hover:border-store-wood/50 group-hover:bg-white group-hover:text-store-navy">
                    <Icon size={20} strokeWidth={1.5} aria-hidden />
                  </span>
                  <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-store-wood/70 group-hover:text-store-wood">
                    {ar ? 'تصفح' : 'Browse'}
                  </span>
                </div>

                <p className="mt-3 font-display text-[17px] font-semibold tracking-tight text-store-navy">
                  {title}
                </p>

                <p className="mt-1.5 text-[12px] leading-relaxed text-store-muted">
                  {guidance}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {subs.map((sub) => (
                    <span
                      key={sub}
                      className="rounded-full bg-store-ivory px-2.5 py-0.5 text-[10px] font-medium text-store-ink/80"
                    >
                      {sub}
                    </span>
                  ))}
                </div>

                <p className="mt-4 text-[11px] font-semibold text-store-wood transition group-hover:underline">
                  {ar ? 'عرض المنتجات ←' : 'View products →'}
                </p>
              </Link>
            );
          })}
        </div>

        {/* Support strip */}
        <div className="mt-8 rounded-xl border border-store-divider bg-store-navy p-5 text-white md:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-store-wood">
            {ar ? 'دعم قبل الشراء' : 'Support before buying'}
          </p>
          <p className="mt-1.5 text-[15px] font-semibold">
            {ar ? 'مش متأكد تختار إيه؟' : "Not sure which product to pick?"}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-white/75">
            {ar
              ? 'تواصل معنا قبل الطلب — بنساعدك تختار المنتج المناسب لاحتياجك وميزانيتك.'
              : 'Contact us before ordering — we help match products to your needs and budget.'}
          </p>
          <Link
            href="/contact"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15"
          >
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
        </div>
      </div>
    </div>
  );
}
