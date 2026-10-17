'use client';

import { useLanguage } from '@/context/LanguageContext';

export default function AnnouncementBar() {
  const { language } = useLanguage();
  const items = language === 'ar'
    ? ['الدفع عند الاستلام', 'توصيل داخل مصر', 'منتجات بضمان', 'أسعار واضحة بالجنيه', 'دعم قبل الشراء']
    : ['Cash on Delivery', 'Delivery across Egypt', 'Warranty-backed products', 'Clear EGP pricing', 'Support before purchase'];
  const marqueeItems = [...items, ...items];

  return (
    <div className="h-8 overflow-hidden bg-black/20 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/80 select-none">
      <div className="marquee-track flex h-8 w-max items-center gap-8">
        {marqueeItems.map((item, i) => (
          <span key={`${item}-${i}`} className="flex items-center gap-8 whitespace-nowrap">
            <span>{item}</span>
            <span className="h-px w-4 bg-wood-500/50" />
          </span>
        ))}
      </div>
    </div>
  );
}
