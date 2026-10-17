'use client';

import ProductRail from '@/components/home/ProductRail';
import { Product } from '@/types';

interface Props {
  products: Product[];
  variant: 'home-essentials' | 'spare-parts';
}

export default function HomeApplianceSegment({ products, variant }: Props) {
  const isSpare = variant === 'spare-parts';

  const copy = isSpare
    ? {
        titleEn: 'Spare parts & aftercare',
        titleAr: 'قطع غيار ومتابعة',
        subEn: 'Keep your appliances running with compatible spare parts and aftercare essentials.',
        subAr: 'قطع متوافقة ومستلزمات متابعة لإبقاء أجهزتك تعمل.',
        href: '/products?category=spare-parts',
        emptyEn: 'List spare parts in your catalog to surface them here.',
        emptyAr: 'أضف قطع الغيار في الكتالوج لتظهر هنا.',
      }
    : {
        titleEn: 'Home essentials',
        titleAr: 'أساسيات المنزل',
        subEn: 'Small appliances, personal care, and health essentials for daily use.',
        subAr: 'أجهزة صغيرة، عناية شخصية، وصحية للاستخدام اليومي.',
        href: '/products?category=small-appliances',
        emptyEn: 'Products in these departments appear here from your live catalog.',
        emptyAr: 'تظهر المنتجات من الأقسام المعنية حسب الكتالوج.',
      };

  return (
    <ProductRail
      title={copy.titleEn}
      titleAr={copy.titleAr}
      subtitle={copy.subEn}
      subtitleAr={copy.subAr}
      products={products.slice(0, 8)}
      tone="white"
      viewAllHref={copy.href}
      sectionClassName={isSpare ? 'border-t border-store-divider' : ''}
      emptyHintEn={copy.emptyEn}
      emptyHintAr={copy.emptyAr}
    />
  );
}
