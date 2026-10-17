'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function PromoStrip() {
  const { language } = useLanguage();

  const bands = [
    {
      title: language === 'ar' ? 'عروض الأجهزة المنزلية' : 'Appliance Offers',
      sub: language === 'ar' ? 'خصومات محددة على منتجات مختارة وسريعة الحركة' : 'Selected discounts on fast-moving products',
      cta: language === 'ar' ? 'تسوق العروض' : 'Shop Deals',
      href: '/products?category=offers',
    },
    {
      title: language === 'ar' ? 'أسعار واضحة بالجنيه' : 'Clear EGP Pricing',
      sub: language === 'ar' ? 'سعر المنتج والمقارنة والتوفير ظاهرة ببساطة' : 'Our price versus listed comparisons and savings, shown plainly',
      cta: language === 'ar' ? 'استكشف' : 'Explore',
      href: '/products',
    },
    {
      title: language === 'ar' ? 'الدفع عند الاستلام' : 'Cash on Delivery',
      sub: language === 'ar' ? 'تأكيد الطلب قبل الشحن والدفع عند وصول المنتج' : 'Order confirmation before shipping and payment on arrival',
      cta: '',
      href: '',
    },
  ];

  return (
    <section className="bg-gray-50 py-8 md:py-10">
      <div className="container-main grid gap-3 md:grid-cols-3 animate-fade-up">
        {bands.map(({ title, sub, cta, href }) => (
          <div key={title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="font-bold text-gray-950">{title}</p>
            <p className="mt-1 text-sm leading-relaxed text-gray-500">{sub}</p>
            {cta && href && (
              <Link
                href={href}
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand-700 transition-colors hover:text-brand-800"
              >
                {cta} <ArrowRight size={13} className="rtl:rotate-180" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
