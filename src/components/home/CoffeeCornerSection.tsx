'use client';

import ProductRail from '@/components/home/ProductRail';
import { Product } from '@/types';

interface Props {
  products: Product[];
}

export default function CoffeeCornerSection({ products }: Props) {
  return (
    <section className="border-y border-store-divider bg-[#faf8f5]">
      <div className="container-main border-s-4 border-store-wood py-0 md:border-s-[6px]">
        <ProductRail
          title="Coffee & machines"
          titleAr="القهوة والماكينات"
          subtitle="Espresso, beans, capsules, grinders — from one appliance department."
          subtitleAr="إسبريسو، حبوب، كبسولات، مطاحن — ضمن قسم الأجهزة."
          products={products.slice(0, 8)}
          tone="ivory"
          viewAllHref="/products?category=coffee-machines"
          sectionClassName="border-0 bg-transparent"
          emptyHintEn="Add coffee machines, coffee, or related SKUs to your catalog to populate this aisle."
          emptyHintAr="أضف ماكينات قهوة أو قهوة أو إكسسوارات في الكتالوج لملء هذا القسم."
        />
      </div>
    </section>
  );
}
