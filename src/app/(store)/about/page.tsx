'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function AboutPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';

  return (
    <div className="bg-store-ivory py-10 md:py-12">
      <div className="container-main">
        <nav className="mb-6 flex items-center gap-1.5 text-sm text-store-muted">
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <span className="font-semibold text-store-ink">{ar ? 'من نحن' : 'About'}</span>
        </nav>

        <section className="rounded-2xl border border-store-divider bg-white p-6 shadow-sm md:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-store-wood">IM ZONE</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-store-navy md:text-4xl">
            {ar ? 'مبني لتجربة تسوق منزلي أذكى في مصر' : 'Built for smarter home shopping in Egypt'}
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-store-ink md:text-base">
            {ar
              ? 'نقدم أجهزة منزلية، وماكينات قهوة، ومستلزمات عناية، وقطع غيار ضمن كتالوج منظم يساعد العميل يختار بشكل أوضح. هدفنا قرار شراء عملي مع دعم قبل الشراء.'
              : 'We curate appliances, coffee gear, care essentials, and spare parts in an organized catalog built for clearer buying decisions, with support before purchase.'}
          </p>
        </section>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <section className="rounded-xl border border-store-divider bg-white p-5 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-store-navy">{ar ? 'قصتنا' : 'Our story'}</h2>
            <p className="mt-2 text-sm text-store-ink">
              {ar
                ? 'IM ZONE موجود ليجعل شراء الأجهزة المنزلية والاحتياجات اليومية أوضح: أقسام منظمة، معلومات مباشرة، وأسعار واضحة بالجنيه المصري مع دعم قبل الشراء.'
                : 'IM ZONE exists to make appliance and home-essentials shopping clearer through organized categories, transparent EGP pricing, and support before buying.'}
            </p>
          </section>
          <section className="rounded-xl border border-store-divider bg-white p-5 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-store-navy">{ar ? 'ما نركز عليه' : 'What we focus on'}</h2>
            <p className="mt-2 text-sm text-store-ink">
              {ar
                ? 'ماكينات القهوة، مستلزمات القهوة، الأجهزة المنزلية الصغيرة، العناية الشخصية، العناية الصحية، وقطع الغيار حسب المتاح.'
                : 'Coffee machines, coffee essentials, small appliances, personal care, health care, and spare parts when available.'}
            </p>
          </section>
          <section className="rounded-xl border border-store-divider bg-white p-5 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-store-navy">{ar ? 'كيف نختار المنتجات' : 'How we choose products'}</h2>
            <p className="mt-2 text-sm text-store-ink">
              {ar
                ? 'اختيارنا يعتمد على الاستخدام العملي، توفر المنتج، سهولة دعمه بعد البيع، وضوح المواصفات، ومدى ملاءمته للبيت المصري.'
                : 'Selection is based on practical use, availability, supportability, clear specs, and relevance to real Egyptian households.'}
            </p>
          </section>
          <section className="rounded-xl border border-store-divider bg-white p-5 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-store-navy">{ar ? 'الشراء بثقة' : 'Buying with confidence'}</h2>
            <ul className="mt-2 space-y-1 text-sm text-store-ink">
              <li>{ar ? 'الدفع عند الاستلام عند التوفر' : 'Cash on delivery where available'}</li>
              <li>{ar ? 'ضمان على المنتجات المؤهلة' : 'Warranty on eligible products'}</li>
              <li>{ar ? 'مساعدة قبل الشراء عند المقارنة بين الموديلات' : 'Support before purchase when comparing models/specs'}</li>
              <li>{ar ? 'تسعير واضح بالجنيه المصري' : 'Clear EGP pricing'}</li>
            </ul>
          </section>
        </div>

        <section className="mt-6 rounded-xl border border-store-divider bg-white p-5 shadow-sm md:p-6">
          <h2 className="font-display text-xl font-semibold text-store-navy">{ar ? 'لعملائنا' : 'For customers'}</h2>
          <p className="mt-2 text-sm text-store-ink">
            {ar
              ? 'إذا كنت تقارن بين موديلات أو مواصفات، يمكنك التواصل معنا قبل الشراء لنساعدك تختار الأنسب للاستخدام الفعلي.'
              : 'If you are comparing models or specs, contact us before buying and we will help you choose based on your real use case.'}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <Link href="/products" className="btn-outline text-sm">
              {ar ? 'تصفح المنتجات' : 'Browse products'}
            </Link>
            <Link href="/contact" className="btn-primary text-sm">
              {ar ? 'تواصل مع الدعم' : 'Contact support'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
