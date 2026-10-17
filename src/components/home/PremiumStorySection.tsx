'use client';

import { CheckCircle, Home, Shield, Truck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

const storiesEn = [
  {
    icon: Home,
    eyebrow: 'Built for Egyptian homes',
    title: 'Carefully selected home essentials',
    body: 'Every product in our catalog is chosen for real home use — durable, practical, and priced fairly for the Egyptian market.',
  },
  {
    icon: Shield,
    eyebrow: 'Trusted appliances',
    title: 'Clear prices. Clear warranty.',
    body: 'No hidden markups. No fine print. Every item comes with transparent pricing, stock clarity, and warranty terms you can rely on.',
  },
  {
    icon: Truck,
    eyebrow: 'Cash on Delivery',
    title: 'Pay when it arrives. No upfront risk.',
    body: 'Order with confidence. Your payment is only collected when the product reaches your door — across all Egyptian governorates.',
  },
];

const storiesAr = [
  {
    icon: Home,
    eyebrow: 'مصنوع للبيت المصري',
    title: 'أجهزة منزلية منتقاة بعناية',
    body: 'كل منتج في متجرنا تم اختياره للاستخدام اليومي الفعلي — متين، عملي، وبسعر مناسب للسوق المصري.',
  },
  {
    icon: Shield,
    eyebrow: 'أجهزة موثوقة',
    title: 'أسعار واضحة. ضمان واضح.',
    body: 'لا زيادات مخفية. لا شروط بالخط الصغير. كل منتج بتسعير شفاف وبيانات مخزون وشروط ضمان يمكن الاعتماد عليها.',
  },
  {
    icon: Truck,
    eyebrow: 'الدفع عند الاستلام',
    title: 'ادفع عند الوصول. بدون مخاطرة.',
    body: 'اطلب بثقة. يتم تحصيل مبلغك فقط عند وصول المنتج لبابك — في جميع محافظات مصر.',
  },
];

export default function PremiumStorySection() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const stories = ar ? storiesAr : storiesEn;

  return (
    <section className="bg-brand-950 py-14 md:py-20">
      <div className="container-main animate-fade-up">
        <div className="mb-10 text-center">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-wood-400">
            {ar ? 'لماذا IM ZONE' : 'The IM ZONE promise'}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
            {ar ? 'تجربة شراء تستحق الثقة' : 'A retail experience built on trust'}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {stories.map(({ icon: Icon, eyebrow, title, body }) => (
            <div
              key={title}
              className="group rounded-2xl border border-brand-800 bg-brand-900 p-7 transition-all duration-200 hover:border-brand-700 hover:bg-brand-800"
            >
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-800 text-wood-400 transition-colors group-hover:bg-brand-700">
                <Icon size={24} />
              </div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-wood-500">{eyebrow}</p>
              <h3 className="mb-3 text-lg font-bold text-white">{title}</h3>
              <p className="text-sm leading-7 text-brand-300">{body}</p>
            </div>
          ))}
        </div>

        {/* Trust indicators */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6">
          {(ar
            ? ['منتجات أصلية بضمان', 'الدفع عند الاستلام', 'توصيل لجميع المحافظات', 'دعم ما بعد البيع']
            : ['Genuine warranty-backed products', 'Cash on Delivery', 'Nationwide delivery', 'After-sales support']
          ).map((item) => (
            <div key={item} className="flex items-center gap-2 text-sm font-semibold text-brand-300">
              <CheckCircle size={15} className="text-wood-500" />
              {item}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
