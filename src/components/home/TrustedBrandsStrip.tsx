'use client';

import Link from 'next/link';
import BrandLogo from '@/components/ui/BrandLogo';
import { useMemo } from 'react';
import { Product } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import { publicBrandLabel } from '@/lib/brandDisplay';

/** Preferred shelf order — only brands with ≥1 active product in `products`. */
/** Mirrors canonical storefront labels (brandDisplay sanitization). */
const PREFERRED_BRANDS_DISPLAY = [
  'Philips',
  'Braun',
  'De’Longhi',
  'Kenwood',
  'Black+Decker',
  'BaByliss',
  'Briva',
  'VGR',
  'Bosch',
  'Tornado',
  'Fresh',
  'Lavazza',
  'illy',
] as const;

const JUNK_TOKENS = /\b(?:im\s*zone|raya|cafelax|unknown|test|n\/a|null)\b/i;

const BRAND_LOGOS: Record<string, string> = {
  philips: 'Philips.svg', braun: 'Braun.svg', delonghi: 'De-Longhi.png',
  kenwood: 'Kenwood.png', blackdecker: 'Black-Decker.svg',
  babyliss: 'BaByliss.svg', briva: 'Briva.png', vgr: 'VGR.png',
};
const logoForBrand = (brand: string) => BRAND_LOGOS[brand.toLowerCase().replace(/[^a-z0-9]/g, '').replace('blackanddecker', 'blackdecker')];

function slugForBrandParam(display: string): string {
  return encodeURIComponent(display.trim());
}

function normKeyFromDisplay(display: string): string {
  return display
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u2032`']/g, "'")
    .replace(/\s+/g, ' ');
}

export default function TrustedBrandsStrip({
  products,
  maxBrands = 10,
}: {
  products: Product[];
  maxBrands?: number;
}) {
  const { language } = useLanguage();
  const ar = language === 'ar';

  const visible = useMemo(() => {
    const counts = new Map<string, { display: string; count: number }>();
    for (const p of products) {
      const raw = (p.brand ?? '').trim();
      if (!raw || JUNK_TOKENS.test(raw)) continue;
      const display = publicBrandLabel(raw).trim();
      if (!display || JUNK_TOKENS.test(display)) continue;
      const key = normKeyFromDisplay(display);
      const cur = counts.get(key);
      if (cur) cur.count += 1;
      else counts.set(key, { display, count: 1 });
    }

    const out: { display: string; count: number; href: string }[] = [];
    for (const label of PREFERRED_BRANDS_DISPLAY) {
      const want = normKeyFromDisplay(label);
      let entry =
        counts.get(want)
        ?? Array.from(counts.entries()).find(([k]) => {
          const kn = normKeyFromDisplay(k);
          return kn === want || kn.replace('+', ' ') === want.replace('+', ' ');
        })?.[1];
      if (entry && entry.count > 0) {
        out.push({
          display: entry.display,
          count: entry.count,
          href: `/products?brand=${slugForBrandParam(entry.display)}`,
        });
      }
      if (out.length >= maxBrands) break;
    }

    /* Fill from remaining catalog brands if shelf under-filled */
    if (out.length < maxBrands) {
      const used = new Set(out.map((x) => normKeyFromDisplay(x.display)));
      const rest = Array.from(counts.values())
        .filter((v) => !used.has(normKeyFromDisplay(v.display)))
        .sort((a, b) => b.count - a.count || a.display.localeCompare(b.display));
      for (const v of rest) {
        out.push({
          display: v.display,
          count: v.count,
          href: `/products?brand=${slugForBrandParam(v.display)}`,
        });
        if (out.length >= maxBrands) break;
      }
    }

    return out.slice(0, maxBrands);
  }, [products, maxBrands]);

  if (visible.length === 0) return null;

  return (
    <section className="store-section border-b border-store-divider bg-ivory-50 py-10 md:py-12">
      <div className="container-main">
        <div className="mb-4">
          <h2 className="section-heading">
            {ar ? 'اكتشف الماركات' : 'Explore our brands'}
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {visible.map(({ display, href, count }) => (
            <Link
              key={display}
              href={href}
              className="flex min-h-[112px] flex-col items-center justify-center gap-3 rounded-xl border border-store-divider bg-white p-4 text-sm font-semibold text-store-navy transition-colors hover:border-store-navy/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-store-navy"
            >
              <BrandLogo src={logoForBrand(display) ? `/brand/partners/${logoForBrand(display)}` : undefined} name={display} className="h-12 w-36 object-contain" />
              <span className="text-xs font-medium text-store-muted">{count} {ar ? 'منتج' : 'products'}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
