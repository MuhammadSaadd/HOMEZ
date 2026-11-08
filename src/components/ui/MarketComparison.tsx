'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { formatPrice } from '@/lib/format';
import { marketComparisonOf, marketLabels, type MarketReference } from '@/lib/pricing';

/* One request per page load, shared by every card (approved comparisons only; see /api/storefront/market-comparisons). */
let pending: Promise<Record<string, MarketReference>> | null = null;
function loadRefs(): Promise<Record<string, MarketReference>> {
  pending ??= fetch('/api/storefront/market-comparisons')
    .then((r) => (r.ok ? r.json() : { items: {} }))
    .then((j) => (j && typeof j.items === 'object' ? j.items : {}))
    .catch(() => ({}));
  return pending;
}

export function useMarketComparison(productId: string | undefined, price: number | undefined) {
  const [ref, setRef] = useState<MarketReference | null>(null);
  useEffect(() => {
    let live = true;
    if (productId) void loadRefs().then((m) => { if (live) setRef(m[productId] ?? null); });
    return () => { live = false; };
  }, [productId]);
  return marketComparisonOf(price, ref);
}

type Props = { productId: string; price: number };

/**
 * A verified competitor price: "At B.TECH 550 EGP (struck) · 121 EGP less (22%)". It is an external price at the
 * date shown, never a former homeX price, so it is labelled with the retailer and the check date.
 */
export default function MarketComparison({ productId, price }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const c = useMarketComparison(productId, price);
  if (!c) return null;
  const L = marketLabels(ar, c);
  const date = new Date(c.observedAt).toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="mt-2 rounded-lg border border-store-divider bg-ivory-50 px-3 py-2 text-sm">
      <p className="text-store-muted">
        {L.at} <span className="line-through">{formatPrice(c.retailerPrice, language)}</span>{' '}
        <span className="font-semibold text-store-navy">· {L.less(formatPrice(c.difference, language))}</span>{' '}
        <span className="ms-1 rounded border border-store-navy/15 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-store-navy">{L.badge}</span>
      </p>
      <a href={c.url} target="_blank" rel="nofollow noopener noreferrer" className="text-xs text-store-muted underline underline-offset-2">
        {L.checked(date)}
      </a>
    </div>
  );
}
