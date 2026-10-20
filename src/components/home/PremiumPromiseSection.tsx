'use client';

import Link from 'next/link';
import { Handshake, LayoutList, Wallet } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

/** Brand promise band. Claims are limited to what the storefront enforces (no warranty terms). */
export default function PremiumPromiseSection() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const points = ar
    ? [
        { icon: Wallet, title: 'أسعار واضحة', text: 'كل الأسعار بالجنيه المصري، والدفع نقدًا عند الاستلام.' },
        { icon: LayoutList, title: 'أقسام منظمة', text: 'تصفح حسب القسم والماركة للوصول إلى المنتج المناسب أسرع.' },
        { icon: Handshake, title: 'دعم قبل الشراء', text: 'راسلنا قبل الطلب إذا كنت غير متأكد من التوافق أو الموديل.' },
      ]
    : [
        { icon: Wallet, title: 'Clear prices', text: 'Every price is in EGP, and you pay in cash when your order arrives.' },
        { icon: LayoutList, title: 'Organised departments', text: 'Browse by department and brand to reach the right product faster.' },
        { icon: Handshake, title: 'Help before you buy', text: 'Message us before ordering if you are unsure about fit or model.' },
      ];

  return (
    <section className="store-section homex-surface border-y border-store-divider py-8 md:py-14" aria-labelledby="promise-title">
      <div className="container-main grid gap-6 md:gap-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-start">
        <div>
          <h2 id="promise-title" className="section-heading max-w-md">
            {ar ? 'طريقك إلى بيت أفضل، بخطوات أبسط.' : 'The journey to a better home, made simpler.'}
          </h2>
          <p className="section-subheading max-w-md">
            {ar
              ? 'homeX يجمع أجهزة البيت اليومية في مكان واحد، بمعلومات مباشرة وطريقة شراء واضحة.'
              : 'homeX brings everyday home appliances together in one place, with straightforward information and a clear way to buy.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/products" className="btn-primary">
              {ar ? 'تسوق المنتجات' : 'Shop products'}
            </Link>
            <Link href="/contact" className="btn-outline">
              {ar ? 'تواصل معنا' : 'Contact us'}
            </Link>
          </div>
        </div>
        <ul className="grid gap-px overflow-hidden rounded-xl border border-store-divider bg-store-divider sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 bg-ivory-50 p-4 md:block md:p-5">
              <Icon size={20} className="mt-0.5 shrink-0 text-homex-terracotta md:mt-0" strokeWidth={1.75} aria-hidden />
              <div><p className="font-semibold text-store-navy md:mt-3">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-store-muted">{text}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
