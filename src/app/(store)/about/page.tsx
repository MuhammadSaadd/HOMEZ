'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { BRAND_TAGLINE } from '@/lib/brand';
import { ORDERING_ENABLED } from '@/lib/sitePublic';
import { FLAT_SHIPPING_FEE } from '@/lib/shipping';
import { formatPrice } from '@/lib/format';
import { STOREFRONT_RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { useDepartmentAvailability, visibleDepartments } from '@/lib/departmentAvailability';

/** Factual store story: what homeX sells, how ordering works, how to get help. No invented history, numbers or guarantees. */
export default function AboutPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const { availability } = useDepartmentAvailability();
  const departments = visibleDepartments(STOREFRONT_RETAIL_DEPARTMENTS, availability);
  const fee = formatPrice(FLAT_SHIPPING_FEE, language);

  const steps = ar
    ? [
        'اختار المنتج وراجع المواصفات والصور والسعر بالجنيه المصري.',
        'أضفه للسلة واكتب اسمك ورقم موبايلك وعنوان التوصيل.',
        `بتدفع نقدًا عند الاستلام. رسوم التوصيل ثابتة ${fee}.`,
      ]
    : [
        'Pick a product and check its specifications, photos and EGP price.',
        'Add it to your cart and enter your name, mobile number and delivery address.',
        `Pay in cash when your order arrives. Delivery is a flat ${fee}.`,
      ];

  return (
    <div className="bg-white">
      <section className="bg-store-navy text-white">
        <div className="container-main py-12 md:py-16">
          <nav className="mb-6 flex items-center gap-1.5 text-sm text-white/65" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
            <Link href="/" className="hover:text-white">{t('home')}</Link>
            <ChevronRight size={14} className="rtl:rotate-180" aria-hidden />
            <span className="font-semibold text-white" aria-current="page">{ar ? 'من نحن' : 'About'}</span>
          </nav>
          <p className="text-sm font-semibold tracking-[0.12em] text-homex-terracotta-soft">{ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight md:text-5xl">
            {ar ? 'homeX: أجهزة لبيتك، بتفاصيل واضحة.' : 'homeX: appliances for your home, explained clearly.'}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/80 md:text-lg">
            {ar
              ? 'بنجمع ماكينات القهوة وأجهزة المطبخ ومنتجات العناية الشخصية من ماركات معروفة في مكان واحد، وكل منتج له اسم الموديل الحقيقي ومواصفات بالعربي والإنجليزي وسعر بالجنيه المصري.'
              : 'We bring coffee machines, kitchen appliances and personal care from established brands into one place. Every product shows its real model name, specifications in English and Arabic, and its price in EGP.'}
          </p>
        </div>
      </section>

      <section className="container-main grid gap-10 py-12 md:grid-cols-2 md:py-16">
        <div>
          <h2 className="font-display text-2xl font-bold text-store-navy">{ar ? 'هتلاقي إيه عندنا' : 'What you will find'}</h2>
          <ul className="mt-4 divide-y divide-store-divider border-y border-store-divider">
            {departments.map((d) => {
              const count = availability.status === 'ready' ? availability.bySlug[d.slug]?.count ?? 0 : null;
              return (
                <li key={d.slug}>
                  <Link href={`/products?category=${d.slug}`} className="flex items-baseline justify-between gap-3 py-3 text-store-navy hover:text-homex-terracotta-ink">
                    <span className="font-semibold">{ar ? d.ar : d.en}</span>
                    {count !== null ? <span className="text-sm text-store-muted">{count} {ar ? 'منتج' : count === 1 ? 'product' : 'products'}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm text-store-muted">
            {ar ? 'لو المنتج مكتوب عليه «السعر قريبًا» يبقى لسه مش متاح للطلب.' : 'Products marked “Price coming soon” are not available to order yet.'}
          </p>
        </div>

        <div>
          {ORDERING_ENABLED ? (
            <>
              <h2 className="font-display text-2xl font-bold text-store-navy">{ar ? 'إزاي تطلب' : 'How ordering works'}</h2>
              <ol className="mt-4 space-y-3">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-homex-terracotta text-sm font-bold text-white">{i + 1}</span>
                    <span className="pt-0.5 text-[15px] leading-relaxed text-store-ink">{s}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          <h2 className="mt-10 font-display text-2xl font-bold text-store-navy">{ar ? 'محتاج مساعدة قبل الشراء؟' : 'Need help before you buy?'}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-store-muted">
            {ar
              ? 'لو بتقارن بين موديلين أو مش متأكد من مقاس أو قدرة، ابعتلنا وهنرد عليك بالتفاصيل المتاحة عن المنتج.'
              : 'Comparing two models, or unsure about a size or power rating? Send us a message and we will reply with the details we have for that product.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/contact" className="btn-primary">{ar ? 'تواصل معنا' : 'Contact us'}</Link>
            <Link href="/return-policy" className="btn-outline">{ar ? 'سياسة الاسترجاع' : 'Return policy'}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
