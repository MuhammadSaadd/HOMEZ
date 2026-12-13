'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { adminApiJson } from '@/lib/adminApiClient';

/** id is the product id, or "<product id>::<color id>" for one color of a product sold in colors. */
type Item = {
  id: string; productId?: string; variantId?: string | null; sku: string; name: string; nameAr: string;
  color?: string; colorAr?: string; image: string; stock: number;
};
type Resp = { ok: boolean; counts: { soldOut: number; one: number; two: number }; items: Item[]; checkedAt: string };

/** Dashboard notification centre for published products at 2, 1 or 0 units (live database values). */
export default function LowStockWidget({ ar, onOpenProduct }: { ar: boolean; onOpenProduct?: (sku: string) => void }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await adminApiJson<Resp>('/api/admin/catalog/low-stock'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load stock.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(item: Item) {
    const n = Number(edit[item.id]);
    if (!Number.isInteger(n) || n < 0 || n > 100000) {
      setError(tx('Enter a whole number of units.', 'أدخل عددًا صحيحًا من القطع.'));
      return;
    }
    setSaving(item.id);
    setError('');
    try {
      await adminApiJson('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: item.productId ?? item.id,
          ...(item.variantId ? { variant_id: item.variantId } : {}),
          new_stock: n,
          reason: 'Low-stock restock (dashboard)',
        }),
      });
      setEdit((e) => ({ ...e, [item.id]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update stock.');
    } finally {
      setSaving(null);
    }
  }

  const c = data?.counts ?? { soldOut: 0, one: 0, two: 0 };
  const urgent = c.soldOut + c.one;
  const tiles = [
    { key: 'soldOut', label: tx('Sold out (0)', 'نفدت (0)'), n: c.soldOut, cls: 'border-red-200 bg-red-50 text-red-800' },
    { key: 'one', label: tx('1 unit left', 'قطعة واحدة'), n: c.one, cls: 'border-orange-200 bg-orange-50 text-orange-900' },
    { key: 'two', label: tx('2 units left', 'قطعتان'), n: c.two, cls: 'border-amber-200 bg-amber-50 text-amber-900' },
  ];

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="low-stock-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="low-stock-title" className="flex items-center gap-2 text-sm font-bold text-gray-900">
          <AlertTriangle size={16} className={urgent ? 'text-red-600' : 'text-gray-400'} aria-hidden />
          {tx('Low stock', 'مخزون منخفض')}
          {urgent ? (
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">{urgent} {tx('urgent', 'عاجل')}</span>
          ) : null}
        </h2>
        <button type="button" onClick={() => void load()} className="btn-outline px-2 py-1 text-xs" disabled={loading} aria-label={tx('Refresh', 'تحديث')}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden /> {tx('Refresh', 'تحديث')}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.key} className={`rounded-lg border px-2 py-2 text-center ${t.cls}`}>
            <p className="text-xl font-black">{data ? t.n : '–'}</p>
            <p className="text-[11px] font-semibold">{t.label}</p>
          </div>
        ))}
      </div>
      {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
      {data && data.items.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">{tx('All published products have 3 or more units.', 'كل المنتجات المنشورة لديها 3 قطع أو أكثر.')}</p>
      ) : null}
      {data && data.items.length > 0 ? (
        <ul className="mt-3 max-h-96 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-100">
          {data.items.map((i) => (
            <li key={i.id} className={`flex flex-wrap items-center gap-2 px-3 py-2 ${i.stock <= 0 ? 'bg-red-50/60' : i.stock === 1 ? 'bg-orange-50/50' : ''}`}>
              <span
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-black text-white ${i.stock <= 0 ? 'bg-red-600' : i.stock === 1 ? 'bg-orange-600' : 'bg-amber-600'}`}
                aria-label={tx(`${i.stock} units`, `${i.stock} قطعة`)}
              >
                {i.stock}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900">
                  {ar && i.nameAr ? i.nameAr : i.name}
                  {i.color ? <span className="ms-1 font-bold text-store-navy">— {ar ? i.colorAr || i.color : i.color}</span> : null}
                </p>
                <p className="font-mono text-[11px] text-gray-500" dir="ltr">{i.sku}</p>
              </div>
              <label className="sr-only" htmlFor={`ls-${i.id}`}>{tx('New stock', 'المخزون الجديد')}</label>
              <input
                id={`ls-${i.id}`}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                placeholder={String(i.stock)}
                value={edit[i.id] ?? ''}
                onChange={(e) => setEdit((s) => ({ ...s, [i.id]: e.target.value }))}
                className="input-base w-20 py-1 text-sm"
              />
              <button type="button" className="btn-primary px-3 py-1 text-xs" disabled={saving === i.id || !(edit[i.id] ?? '').trim()} onClick={() => void save(i)}>
                {saving === i.id ? tx('Saving…', 'جارٍ الحفظ…') : tx('Update stock', 'تحديث المخزون')}
              </button>
              {onOpenProduct ? (
                <button type="button" className="text-xs font-bold text-brand-700 hover:underline" onClick={() => onOpenProduct(i.sku)}>
                  {tx('Open', 'فتح')}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
