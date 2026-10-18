'use client';

import Link from 'next/link';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { departmentChildren, useDepartmentAvailability, visibleDepartments } from '@/lib/departmentAvailability';
import { departmentIcon } from '@/lib/departmentIcons';
import { useLanguage } from '@/context/LanguageContext';

/**
 * Compact department row on paper ground. Lists only departments that currently have approved
 * products; sub-lines come from the live child shelves, never from hard-coded examples.
 */
export default function CategoryVisualStrip() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const { availability } = useDepartmentAvailability();
  const departments = visibleDepartments(RETAIL_DEPARTMENTS, availability);

  // Nothing to browse yet: no strip (the page shows its own catalogue state).
  if (availability.status === 'ready' && departments.length === 0) return null;

  return (
    <section className="store-section border-b border-store-divider bg-ivory-50 py-8 md:py-10" aria-labelledby="dept-strip-title">
      <div className="container-main">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 id="dept-strip-title" className="font-display text-lg font-bold tracking-tight text-store-navy md:text-xl">
            {ar ? 'تسوّق حسب القسم' : 'Shop by department'}
          </h2>
          <Link
            href="/categories"
            className="text-sm font-semibold text-store-wood underline-offset-4 hover:underline"
          >
            {ar ? 'كل الأقسام' : 'All categories'}
          </Link>
        </div>

        {availability.status === 'loading' ? (
          <div className="flex gap-3 overflow-hidden" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 min-w-[148px] flex-1 rounded-lg skeleton-shimmer" />
            ))}
          </div>
        ) : (
          <div className="flex snap-x snap-mandatory gap-0 overflow-x-auto overscroll-x-contain scroll-smooth border-y border-store-divider/50 bg-white/70 px-1 py-0.5 [-ms-overflow-style:none] [scrollbar-width:none] md:flex-wrap md:overflow-visible md:border-0 md:bg-transparent md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden">
            {departments.map((d) => {
              const Icon = departmentIcon(d.slug);
              const kids = departmentChildren(availability, d.slug).slice(0, 2);
              return (
                <Link
                  key={d.slug}
                  href={`/products?category=${d.slug}`}
                  className="group flex min-w-[148px] shrink-0 snap-start items-start gap-2.5 rounded-lg border-e border-store-divider/60 py-3 pe-3 ps-1 transition-colors duration-200 last:border-e-0 hover:bg-white md:min-w-0 md:flex-1 md:px-2.5"
                >
                  <span className="category-strip-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-homex-stone text-store-navy group-hover:text-homex-terracotta-ink">
                    <Icon size={18} strokeWidth={1.5} aria-hidden />
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block font-display text-[13px] font-bold leading-tight text-store-navy md:text-sm">
                      {ar ? d.ar : d.en}
                    </span>
                    {kids.length > 0 ? (
                      <span className="mt-0.5 block text-xs leading-snug text-store-muted">
                        {kids.map((k) => (ar ? k.ar : k.en)).join(ar ? '، ' : ', ')}
                      </span>
                    ) : null}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
