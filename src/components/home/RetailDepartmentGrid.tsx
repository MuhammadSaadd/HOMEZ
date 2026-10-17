'use client';

import Link from 'next/link';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { useLanguage } from '@/context/LanguageContext';

export default function RetailDepartmentGrid() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="border-y border-store-divider bg-white py-8 md:py-10">
      <div className="container-main">
        <div className="mb-6 border-b border-store-divider pb-4">
          <p className="section-eyebrow">{ar ? 'الأقسام' : 'Departments'}</p>
          <h2 className="section-heading text-store-ink">
            {ar ? 'تسوق حسب القسم' : 'Shop by department'}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-store-muted">
            {ar
              ? 'أجهزة منزلية، قهوة، عناية شخصية وصحية، وقطع غيار — بنفس تجربة المتجر الكبير.'
              : 'Appliances, coffee, personal and health care, and spare parts — structured like a serious retail floor.'}
          </p>
        </div>

        <div className="grid gap-px bg-store-divider sm:grid-cols-2 lg:grid-cols-3">
          {RETAIL_DEPARTMENTS.map((dept) => {
            const title = ar ? dept.ar : dept.en;
            const subs = ar ? dept.subAr : dept.subEn;
            return (
              <div
                key={dept.slug}
                className="flex flex-col border border-store-divider bg-ivory-50 p-4 md:p-5"
              >
                <h3 className="font-display text-base font-semibold text-store-navy">{title}</h3>
                <ul className="mt-2 flex-1 space-y-1 text-[13px] leading-snug text-store-muted">
                  {subs.map((line) => (
                    <li key={line} className="flex gap-2">
                      <span className="text-store-wood" aria-hidden>·</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/products?category=${dept.slug}`}
                  className="mt-4 inline-flex w-fit items-center border border-store-navy bg-store-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0c1928]"
                >
                  {ar ? 'تسوق القسم' : 'Shop category'}
                </Link>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-xs text-store-muted">
          {ar ? 'روابط الأقسام تعرض المنتجات الفعلية من الكتالوج عند توفرها.' : 'Department links show live catalog products when available.'}
        </p>
      </div>
    </section>
  );
}
