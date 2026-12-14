'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/format';
import { swatchBackground } from '@/lib/colorSwatch';
import type { PublicProductColor } from '@/lib/productColors';

/* One request per page load, shared by every card (see /api/storefront/product-colors). */
let pending: Promise<Record<string, PublicProductColor[]>> | null = null;
function loadColors(): Promise<Record<string, PublicProductColor[]>> {
  pending ??= fetch('/api/storefront/product-colors')
    .then((r) => (r.ok ? r.json() : { items: {} }))
    .then((j) => (j && typeof j.items === 'object' ? j.items : {}))
    .catch(() => ({}));
  return pending;
}

/** The colors of a product sold in colors (undefined while loading or for products without colors). */
export function useProductColors(productId: string | undefined, enabled: boolean): PublicProductColor[] | undefined {
  const [colors, setColors] = useState<PublicProductColor[] | undefined>(undefined);
  useEffect(() => {
    let live = true;
    if (productId && enabled) void loadColors().then((m) => { if (live) setColors(m[productId]); });
    return () => { live = false; };
  }, [productId, enabled]);
  return colors;
}

const MAX_DOTS = 5;

type Props = {
  colors: PublicProductColor[];
  /** Product URL segment (slug or id); a dot opens the product with that color selected. */
  href: string;
  /** Price of colors without their own price. */
  fallbackPrice: number;
  language: 'en' | 'ar';
};

/**
 * Color dots on a product card. Each dot names the color and its price (title + accessible label) and opens the
 * product page with that color selected; on phones there is no hover, so tapping is how a color is seen.
 */
export default function ProductColorDots({ colors, href, fallbackPrice, language }: Props) {
  const ar = language === 'ar';
  if (colors.length < 2) return null;
  const shown = colors.slice(0, MAX_DOTS);
  const more = colors.length - shown.length;
  return (
    <ul className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label={ar ? 'الألوان المتاحة' : 'Available colors'}>
      {shown.map((c) => {
        const name = ar ? c.colorAr || c.color : c.color;
        const price = formatPrice(c.price ?? fallbackPrice, language);
        const label = c.inStock ? `${name} · ${price}` : `${name} · ${price} · ${ar ? 'نفد' : 'sold out'}`;
        return (
          <li key={c.id}>
            <Link
              href={`/products/${href}?variant=${encodeURIComponent(c.id)}`}
              title={label}
              aria-label={label}
              className={`relative block h-5 w-5 rounded-full border border-store-divider shadow-[inset_0_0_0_1px_rgba(255,255,255,0.6)] outline-offset-2 transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-store-petrol ${c.inStock ? '' : 'opacity-40'}`}
              style={{ background: swatchBackground(c.color) }}
            >
              {c.inStock ? null : (
                // Sold out: a diagonal stroke, so it is not told by fading alone.
                <span aria-hidden className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,transparent_45%,#5b5b5b_45%,#5b5b5b_55%,transparent_55%)]" />
              )}
            </Link>
          </li>
        );
      })}
      {more > 0 ? (
        <li>
          <Link href={`/products/${href}`} className="text-[11px] font-semibold text-store-muted hover:underline">
            +{more}
          </Link>
        </li>
      ) : null}
    </ul>
  );
}
