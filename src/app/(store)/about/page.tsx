'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import HomexLogo from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';

/** About homeX: brand story only. No figures, history, guarantees or ordering instructions (those live on help pages). */
export default function AboutPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';

  const values = ar
    ? [
        { title: 'اختيار عملي', text: 'أجهزة بنستخدمها كل يوم في البيت: قهوة الصبح، وأكل البيت، والعناية الشخصية. بنختار موديلات معروفة ونعرضها بأسمائها الحقيقية.' },
        { title: 'تفاصيل واضحة', text: 'صور حقيقية ومواصفات مكتوبة بالعربي والإنجليزي، علشان تقارن وتختار وانت مطمّن من غير لف.' },
        { title: 'حد يرد عليك', text: 'لو محتار بين جهازين أو عندك سؤال، اكتبلنا. هدفنا إنك تشتري الحاجة اللي تناسب بيتك فعلًا.' },
      ]
    : [
        { title: 'Practical choices', text: 'Appliances that earn their place at home: the morning coffee, everyday cooking and personal care. We stock established brands and list every model by its real name.' },
        { title: 'Clear details', text: 'Real photos and specifications in English and Arabic, so you can compare and decide without guesswork.' },
        { title: 'Someone to ask', text: 'Torn between two models or have a question? Write to us. We would rather help you choose well than sell you the wrong thing.' },
      ];

  return (
    <div className="bg-white">
      <section className="border-b border-store-divider bg-ivory-50">
        <div className="container-main py-12 md:py-20">
          <nav className="mb-8 flex items-center gap-1.5 text-sm text-store-muted" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
            <Link href="/" className="hover:text-store-navy">{t('home')}</Link>
            <ChevronRight size={14} className="rtl:rotate-180" aria-hidden />
            <span className="font-semibold text-store-navy" aria-current="page">{ar ? 'من نحن' : 'About us'}</span>
          </nav>
          <HomexLogo className="text-4xl md:text-5xl" />
          <p className="mt-3 text-sm font-semibold tracking-[0.12em] text-homex-terracotta-ink">{ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}</p>
          <h1 className="mt-6 max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-store-navy md:text-5xl">
            {ar ? 'بيت أذكى بيبدأ بأجهزة مختارة صح.' : 'A smarter home starts with well-chosen appliances.'}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-store-ink md:text-lg">
            {ar
              ? 'homeX متجر أونلاين لأجهزة البيت والعناية الشخصية. فكرتنا بسيطة: نجمعلك أجهزة من ماركات موثوقة في مكان واحد، ونعرضها بوضوح، ونكون موجودين لو احتجت مساعدة.'
              : 'homeX is an online store for home appliances and personal care. The idea is simple: bring trusted brands together in one place, present them clearly, and be there when you need a hand.'}
          </p>
        </div>
      </section>

      <section className="container-main py-12 md:py-16">
        <h2 className="font-display text-2xl font-bold text-store-navy md:text-3xl">{ar ? 'إحنا مهتمين بإيه' : 'What we care about'}</h2>
        <ul className="mt-8 grid gap-8 md:grid-cols-3">
          {values.map((v) => (
            <li key={v.title} className="border-t-2 border-homex-terracotta pt-4">
              <h3 className="text-lg font-bold text-store-navy">{v.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-store-muted">{v.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-store-navy text-white">
        <div className="container-main flex flex-col items-start gap-5 py-10 md:flex-row md:items-center md:justify-between md:py-12">
          <div>
            <h2 className="font-display text-2xl font-bold">{ar ? 'عندك سؤال؟' : 'Have a question?'}</h2>
            <p className="mt-2 max-w-xl text-white/75">
              {ar ? 'ابعتلنا عن أي منتج أو طلب، وهنرد عليك.' : 'Message us about any product or order and we will get back to you.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/contact" className="btn-accent px-6">{ar ? 'تواصل معنا' : 'Contact us'}</Link>
            <Link href="/products" className="inline-flex min-h-[44px] items-center rounded-lg border border-white/30 px-6 text-sm font-semibold text-white hover:bg-white/[0.06]">
              {ar ? 'تصفح المنتجات' : 'Browse products'}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
