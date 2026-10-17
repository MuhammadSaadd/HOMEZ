'use client';

import Link from 'next/link';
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
  'Bosch',
  'Tornado',
  'Fresh',
  'Lavazza',
  'illy',
] as const;

const JUNK_TOKENS = /\b(?:im\s*zone|raya|cafelax|unknown|test|n\/a|null)\b/i;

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
    <section className="store-section mx-auto max-w-[1280px] border-x-0 border-b border-store-divider bg-[#faf8f5]/95 py-5 md:border-transparent md:bg-transparent md:py-6">
      <div className="container-main">
        <div className="mb-4">
          <p className="section-kicker">{ar ? 'العلامات' : 'Brands'}</p>
          <h2 className="font-display text-lg font-semibold tracking-tight text-store-navy md:text-xl">
            {ar ? 'تسوق من علامات موثوقة' : 'Shop trusted brands'}
          </h2>
        </div>
        <div className="-mx-1 flex flex-wrap gap-2 px-1 md:mx-0 md:gap-3 md:px-0">
          {visible.map(({ display, href }) => (
            <Link
              key={display}
              href={href}
              className="rounded-full border border-store-divider bg-ivory-50 px-3.5 py-2 text-xs font-semibold text-store-navy transition hover:border-store-wood/55 hover:bg-white"
            >
              {display}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
