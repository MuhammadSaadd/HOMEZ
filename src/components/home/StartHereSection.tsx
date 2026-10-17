'use client';

import Link from 'next/link';
import { Coffee, Tag, User, UtensilsCrossed } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export default function StartHereSection() {
  const { language } = useLanguage();
  const ar = language === 'ar';

  return (
    <section className="store-section border-b border-store-divider bg-white py-6 md:py-7">
      <div className="container-main max-w-full overflow-x-hidden">
        <div className="mb-4">
          <p className="section-kicker">{ar ? 'البدء السريع' : 'Start here'}</p>
          <h2 className="font-display text-[1.45rem] font-semibold tracking-tight text-store-navy md:text-3xl">
            {ar ? 'اختر مسار الشراء الأنسب' : 'Pick your fastest path to buy'}
          </h2>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] md:grid md:grid-cols-2 md:gap-4 md:overflow-visible lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
          {[
            {
              key: 'coffee-setup',
              icon: Coffee,
              title: ar ? 'جهّز ركن القهوة' : 'Build your coffee setup',
              subtitle: ar
                ? 'ماكينات، حبوب، كبسولات، وإكسسوارات لتجربة قهوة في البيت.'
                : 'Machines, beans, capsules, and accessories for your home setup.',
              href: '/products?category=coffee-machines',
            },
            {
              key: 'kitchen',
              icon: UtensilsCrossed,
              title: ar ? 'أساسيات المطبخ اليومية' : 'Kitchen daily essentials',
              subtitle: ar
                ? 'قلايات هوائية، غلايات، خلاطات، أفران، وأجهزة استخدام يومي.'
                : 'Air fryers, kettles, blenders, ovens, and daily-use appliances.',
              href: '/products?category=kitchen-appliances',
            },
            {
              key: 'personal',
              icon: User,
              title: ar ? 'عناية شخصية مختارة' : 'Personal care picks',
              subtitle: ar
                ? 'مجففات شعر، ماكينات تشذيب، حلاقة، وتجهيزات عملية.'
                : 'Hair dryers, trimmers, shavers, and grooming essentials.',
              href: '/products?category=personal-care',
            },
            {
              key: 'deals',
              icon: Tag,
              title: ar ? 'أفضل قيمة' : 'Best value deals',
              subtitle: ar
                ? 'منتجات بتوفير بالجنيه المصري عندما يتوفر سعر مرجعي أعلى.'
                : 'Products with clear EGP savings when available.',
              href: '/offers',
            },
          ].map(({ key, icon: Icon, title, subtitle, href }) => (
            <Link
              key={key}
              href={href}
              className="group min-w-[240px] max-w-[min(280px,92vw)] rounded-xl border border-store-divider bg-store-ivory/35 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-store-wood/40 hover:shadow-card-hover md:max-w-none md:min-w-0"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-store-divider bg-white text-store-wood transition group-hover:scale-[1.03] group-hover:text-store-navy">
                <Icon size={17} />
              </span>
              <p className="mt-2.5 font-display text-lg font-semibold tracking-tight text-store-navy">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-store-muted">{subtitle}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
