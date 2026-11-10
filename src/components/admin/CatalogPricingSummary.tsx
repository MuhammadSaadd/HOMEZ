'use client';

import { useEffect, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';

type Overview = { published: number; saved: number; live: number; disabled: number; without: number };

/**
 * Dashboard row: catalogue health + static price comparison status, from real data only
 * (products already loaded by the dashboard; comparison counts from the Static Price Comparisons API).
 */
export default function CatalogPricingSummary({ ar, total, published, attention, onOpen }: {
  ar: boolean; total: number; published: number; attention: number; onOpen: (section: string) => void;
}) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    adminApiJson<{ overview: Overview }>('/api/admin/price-intel')
      .then((r) => { if (alive) setOv(r.overview); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const tx = (en: string, a: string) => (ar ? a : en);
  const cards: { label: string; value: string | number; tone: string; section: string; hint?: string }[] = [
    { label: tx('Products', 'المنتجات'), value: total, tone: 'text-gray-950', section: 'Products' },
    { label: tx('Published', 'منشور'), value: published, tone: 'text-green-700', section: 'Products' },
    { label: tx('Hidden / draft', 'مخفي / مسودة'), value: Math.max(0, total - published), tone: 'text-gray-700', section: 'Products' },
    { label: tx('Need attention', 'محتاجة مراجعة'), value: attention, tone: attention ? 'text-amber-700' : 'text-gray-950', section: 'Products', hint: tx('missing image or description, or flagged for review', 'ناقصها صورة أو وصف أو متعلّمة للمراجعة') },
    { label: tx('Active price comparisons', 'مقارنات أسعار ظاهرة'), value: ov ? ov.live : failed ? '—' : '…', tone: 'text-brand-700', section: 'Static Price Comparisons', hint: tx('only savings of 5% or more are shown', 'بيظهر بس التوفير 5% أو أكتر') },
    { label: tx('Without a comparison', 'من غير مقارنة'), value: ov ? ov.published - ov.live : failed ? '—' : '…', tone: 'text-gray-700', section: 'Static Price Comparisons' },
  ];
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {cards.map((c) => (
        <button key={c.label} type="button" onClick={() => onOpen(c.section)} title={c.hint}
          className="rounded-lg border border-slate-200 bg-white p-4 text-start shadow-sm transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand-300">
          <p className="text-[11px] font-semibold text-gray-500">{c.label}</p>
          <p className={`mt-2 text-2xl font-black ${c.tone}`} dir="ltr">{c.value}</p>
        </button>
      ))}
    </section>
  );
}
