'use client';

import { useMemo } from 'react';
import ProductRail from '@/components/home/ProductRail';
import LazyMount from '@/components/ui/LazyMount';
import { buildConversionHomeSections } from '@/lib/homepageMerchandising';
import type { Product } from '@/types';

export default function HomeMerchandisingRails({
  products,
  ar,
}: {
  products: Product[];
  ar: boolean;
}) {
  const sections = useMemo(() => buildConversionHomeSections(products, { maxPer: 8 }), [products]);
  if (!sections.length) return null;

  return (
    <>
      {sections.map((section, idx) => {
        const rail = (
          <ProductRail
            key={section.key}
            title={ar ? section.titleAr : section.titleEn}
            subtitle={ar ? 'منتجات متوفرة الآن بأسعارها الحالية.' : 'Available now, at current prices.'}
            products={section.products}
            tone="ivory"
            viewAllHref={section.href}
            imageLoading={idx === 0 ? 'eager' : 'lazy'}
          />
        );
        // The first rail is likely visible on load; later ones mount as the visitor scrolls toward them.
        return idx === 0 ? rail : <LazyMount key={section.key} minHeight={480}>{rail}</LazyMount>;
      })}
    </>
  );
}
