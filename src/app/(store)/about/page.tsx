'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { HomexSymbol } from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';

/**
 * Brand story copy is taken from the supplied homeX brand sheet. Arabic lines are working
 * translations pending brand approval.
 */
export default function AboutPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';

  const pillars = ar
    ? [
        { title: 'الاختيار', text: 'ماكينات قهوة، أجهزة منزلية صغيرة، عناية شخصية وصحية، وقطع غيار في أقسام واضحة.' },
        { title: 'التواصل', text: 'تواصل معنا قبل الشراء إذا كنت تقارن بين موديلات أو مواصفات، لنساعدك في اختيار ما يناسب استخدامك.' },
        { title: 'بيت في حركة', text: 'أسعار واضحة بالجنيه المصري، والدفع نقدًا عند الاستلام.' },
      ]
    : [
        { title: 'Choice', text: 'Coffee machines, small appliances, personal and health care, and spare parts in clear departments.' },
        { title: 'Connection', text: 'Talk to us before buying if you are comparing models or specs, and we will help you choose for how you actually live.' },
        { title: 'A home in motion', text: 'Clear EGP prices, and you pay in cash when your order arrives.' },
      ];

  return (
    <div className="bg-store-ivory">
      <section className="relative overflow-hidden bg-store-navy text-white">
        <HomexSymbol className="pointer-events-none absolute -bottom-10 h-[130%] w-auto text-homex-terracotta opacity-[0.12] ltr:-right-16 rtl:-left-16" />
        <div className="container-main relative py-12 md:py-20">
          <nav className="mb-8 flex items-center gap-1.5 text-sm text-white/65" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
            <Link href="/" className="hover:text-white">{t('home')}</Link>
            <ChevronRight size={14} className="rtl:rotate-180" aria-hidden />
            <span className="font-semibold text-white" aria-current="page">{ar ? 'من نحن' : 'About'}</span>
          </nav>
          <p className="text-sm font-semibold tracking-[0.14em] text-homex-terracotta-soft">{ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-[-0.03em] md:text-6xl">
            {ar ? 'homeX هو المكان الذي تلتقي فيه الإمكانيات بالبيت.' : 'homeX is where possibility meets home.'}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/80">
            {ar
              ? 'يجمع الناس والمساحات والحلول معًا، ليجعل الطريق إلى بيت أفضل أبسط وأكثر تواصلًا وأكثر إنسانية.'
              : 'It brings together people, spaces and solutions — making the journey to a better home simpler, more connected and more human.'}
          </p>
        </div>
      </section>

      <section className="container-main py-12 md:py-16">
        <p className="max-w-2xl text-2xl font-semibold leading-snug tracking-tight text-store-navy md:text-3xl">
          {ar ? 'حرف X يمثل نقطة التقاء كل ما يجعل البيت يعمل.' : 'The X represents the intersection of everything that makes a home work.'}
        </p>
        <ul className="mt-10 grid gap-px overflow-hidden rounded-xl border border-store-divider bg-store-divider md:grid-cols-3">
          {pillars.map((p) => (
            <li key={p.title} className="bg-white p-6">
              <h2 className="text-lg font-bold text-store-navy">{p.title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-store-muted">{p.text}</p>
            </li>
          ))}
        </ul>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/products" className="btn-primary">
            {ar ? 'تصفح المنتجات' : 'Browse products'}
          </Link>
          <Link href="/contact" className="btn-outline">
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
        </div>
      </section>
    </div>
  );
}
