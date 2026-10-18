'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { departmentChildren, useDepartmentAvailability, visibleDepartments } from '@/lib/departmentAvailability';
import { departmentIcon } from '@/lib/departmentIcons';
import { productCountPhrase } from '@/lib/format';
import ServiceState from '@/components/ui/ServiceState';

export default function CategoriesPage() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const { availability, retry } = useDepartmentAvailability();
  const depts = visibleDepartments(RETAIL_DEPARTMENTS, availability);

  return (
    <div className="min-h-screen bg-store-ivory">
      <div className="bg-store-navy text-white">
        <div className="container-main py-10 md:py-14">
          <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
            {ar ? 'تسوّق حسب القسم' : 'Shop by department'}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/75">
            {ar
              ? 'اختر القسم لتشوف المنتجات المتاحة فيه وأسعارها بالجنيه المصري.'
              : 'Pick a department to see the products available in it, with prices in EGP.'}
          </p>
        </div>
      </div>

      <div className="container-main py-8 md:py-12">
        {availability.status === 'loading' ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i} className="h-44 rounded-xl skeleton-shimmer" />
            ))}
          </ul>
        ) : availability.status === 'unavailable' ? (
          <ServiceState kind="unavailable" onRetry={retry} />
        ) : depts.length === 0 ? (
          <ServiceState
            kind="empty"
            title={ar ? 'لا توجد منتجات متاحة حاليًا' : 'No products are available yet'}
            body={ar ? 'ستظهر الأقسام هنا بمجرد إضافة منتجات إليها.' : 'Departments will appear here as soon as products are added to them.'}
            action={{ href: '/contact', label: ar ? 'تواصل معنا' : 'Contact us' }}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {depts.map((dept) => {
              const Icon = departmentIcon(dept.slug);
              const title = ar ? dept.ar : dept.en;
              const guidance = ar ? dept.guidanceAr : dept.guidanceEn;
              const kids = departmentChildren(availability, dept.slug);
              const count = availability.status === 'ready' ? availability.bySlug[dept.slug]?.count ?? 0 : 0;

              return (
                <li key={dept.slug}>
                  <Link
                    href={`/products?category=${dept.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-store-divider bg-white p-5 transition-colors hover:border-store-navy/30"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-homex-stone text-store-navy group-hover:text-homex-terracotta-ink">
                        <Icon size={20} strokeWidth={1.6} aria-hidden />
                      </span>
                      <span className="rounded-full bg-ivory-100 px-2.5 py-0.5 text-xs font-semibold text-store-ink">
                        {productCountPhrase(count, ar ? 'ar' : 'en')}
                      </span>
                    </div>

                    <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-store-navy">{title}</h2>

                    {guidance ? <p className="mt-1.5 text-sm leading-relaxed text-store-muted">{guidance}</p> : null}

                    {kids.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {kids.map((k) => (
                          <span key={k.en} className="rounded-full bg-ivory-100 px-2.5 py-0.5 text-xs font-medium text-store-ink">
                            {ar ? k.ar : k.en}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-store-wood group-hover:underline">
                      {ar ? 'عرض المنتجات' : 'View products'}
                      <ArrowRight size={15} className="rtl:rotate-180" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-8 flex flex-col gap-4 rounded-xl bg-store-navy p-6 text-white md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold">{ar ? 'مش متأكد تختار إيه؟' : 'Not sure which product to pick?'}</h2>
            <p className="mt-1 text-sm leading-relaxed text-white/75">
              {ar
                ? 'تواصل معنا قبل الطلب ونساعدك تختار المنتج المناسب لاحتياجك وميزانيتك.'
                : 'Contact us before ordering and we will help match products to your needs and budget.'}
            </p>
          </div>
          <Link href="/contact" className="btn-accent shrink-0">
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
        </div>
      </div>
    </div>
  );
}
