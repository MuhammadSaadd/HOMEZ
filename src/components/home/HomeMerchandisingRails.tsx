'use client';

import ProductRail from '@/components/home/ProductRail';
import { buildConversionHomeSections } from '@/lib/homepageMerchandising';
import type { Product } from '@/types';

export default function HomeMerchandisingRails({
  products,
  ar,
}: {
  products: Product[];
  ar: boolean;
}) {
  const sections = buildConversionHomeSections(products, { maxPer: 8 });
  if (!sections.length) return null;

  return (
    <>
      {sections.map((section, idx) => (
        <ProductRail
          key={section.key}
          title={ar ? section.titleAr : section.titleEn}
          subtitle={ar ? 'منتجات متوفرة وفق الفلتر الفعلي (صورة وسعر ومخزون).' : 'In-stock picks with image and pricing — refreshed from live catalog.'}
          products={section.products}
          tone="ivory"
          viewAllHref={section.href}
          sectionClassName="reveal-on-scroll"
          emptyHintEn="No qualifying products for this shelf."
          emptyHintAr="لا توجد منتجات مؤهّلة لهذا القسم حالياً."
          imageLoading={idx === 0 ? 'eager' : 'lazy'}
        />
      ))}
    </>
  );
}
