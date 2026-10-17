'use client';

import Link from 'next/link';
import { Gem, Handshake, LayoutList, ShieldCheck, Wallet } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function PremiumPromiseSection() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const points = ar
    ? [
        { icon: Wallet, text: 'أسعار واضحة بالجنيه المصري — لا تكاليف مخفية' },
        { icon: ShieldCheck, text: 'الدفع عند الاستلام + ضمان 6 أشهر' },
        { icon: LayoutList, text: 'تشكيلة منتجات مختارة ومنظمة حسب القسم' },
        { icon: Handshake, text: 'دعم قبل الشراء لاتخاذ القرار الأنسب' },
      ]
    : [
        { icon: Wallet, text: 'Clear EGP pricing — no hidden charges' },
        { icon: ShieldCheck, text: 'Cash on delivery + 6-month warranty' },
        { icon: LayoutList, text: 'Curated catalog organized by department' },
        { icon: Handshake, text: 'Support before buying to guide your choice' },
      ];

  return (
    <section className="store-section border-b border-store-divider bg-gradient-to-r from-[#0b1727] via-[#10263f] to-[#132a45] py-8 text-white md:py-10">
      <div className="container-main">
        <div className="grid gap-6 rounded-2xl border border-white/15 bg-black/20 p-5 md:grid-cols-[1.1fr_1fr] md:items-center md:p-7">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-store-wood">
              {ar ? 'تسوق بثقة' : 'Shop with confidence'}
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight md:text-3xl">
              {ar ? 'أسعار واضحة. دفع عند الاستلام. دعم قبل الشراء.' : 'Clear EGP pricing, cash on delivery, and support before buying.'}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85 md:text-[15px]">
              {ar
                ? 'IM ZONE: متجر أجهزة منزلية مصري — تشكيلة عملية، معلومات مباشرة، ومتابعة من الاختيار حتى الاستلام.'
                : 'IM ZONE: Egyptian home appliance retailer — practical selection, straightforward info, and support from choice to delivery.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link href="/products" className="inline-flex items-center gap-2 rounded-lg bg-store-wood px-4 py-2 text-sm font-semibold text-white transition hover:bg-store-wood/85">
                {ar ? 'تسوق المنتجات' : 'Shop products'}
              </Link>
              <Link href="/contact" className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold transition hover:border-store-wood/70 hover:bg-white/15">
                <Gem size={15} />
                {ar ? 'دعم قبل الشراء' : 'Support before buying'}
              </Link>
            </div>
          </div>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-2.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white/90">
                <Icon size={16} className="mt-0.5 shrink-0 text-store-wood" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
