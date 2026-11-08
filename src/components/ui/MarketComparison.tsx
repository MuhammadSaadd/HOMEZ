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
 * Product-page comparison against one verified market listing for the same model. No retailer is named publicly;
 * the explanation and check date make clear it is not a previous homeX price.
 */
export default function MarketComparison({ productId, price }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const c = useMarketComparison(productId, price);
  if (!c) return null;
  const L = marketLabels(ar, c);
  const date = new Date(c.observedAt).toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="mt-2 rounded-lg border border-homex-terracotta-ink/25 bg-ivory-50 px-3 py-2 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="rounded-md bg-homex-terracotta-ink px-1.5 py-0.5 text-xs font-bold text-white">{L.badge}</span>
        <span className="text-store-muted">{L.market} <span className="line-through">{formatPrice(c.retailerPrice, language)}</span></span>
      </p>
      <p className="mt-1 font-semibold text-homex-terracotta-ink">{L.save(formatPrice(c.difference, language))}</p>
      <p className="mt-1 text-xs text-store-muted">{L.explain(date)}</p>
    </div>
  );
}
