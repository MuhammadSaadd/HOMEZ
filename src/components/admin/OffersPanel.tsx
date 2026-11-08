'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';
import RegularPriceReview from '@/components/admin/RegularPriceReview';
import MarketComparisonReview from '@/components/admin/MarketComparisonReview';

type Row = { id: string; sku: string; brand: string; model: string; name_en: string; name_ar: string; price: number; old_price_egp: number | null; stock_count: number; image: string | null; kind?: 'offer' | 'reference' };
type PreviewRow = { id: string; sku: string; name: string; previous_price: number; sale_price: number; saving: number; percent: number; stock: number; problems: string[]; margin_note: string };

/**
 * Genuine offers: lower the CURRENT approved price of chosen products. The current price becomes the struck-through
 * price; nothing else can be entered as a "previous price". Preview → reason + confirmation → apply. Owner only.
 */
export default function OffersPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [products, setProducts] = useState<Row[]>([]);
  const [active, setActive] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ products: Row[]; active: Row[] }>('/api/admin/offers');
      setProducts(r.products ?? []);
      setActive(r.active ?? []);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return products.filter((p) => !(Number(p.old_price_egp) > Number(p.price)) && !(p.id in chosen) && `${p.brand} ${p.model} ${p.name_en} ${p.sku}`.toLowerCase().includes(s)).slice(0, 15);
  }, [products, q, chosen]);
  const items = Object.entries(chosen).map(([id, v]) => ({ id, sale_price: Number(String(v).replace(/,/g, '')) }));

  async function run(action: 'preview' | 'apply') {
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApiJson<{ preview?: PreviewRow[]; results?: { ok: boolean }[] }>('/api/admin/offers', {
        method: 'POST',
        body: JSON.stringify(action === 'apply' ? { action, items, reason, confirm } : { action, items }),
      });
      if (action === 'preview') setPreview(r.preview ?? []);
      else {
        const done = (r.results ?? []).filter((x) => x.ok).length;
        setMsg({ ok: true, text: tx(`${done} offer(s) started. The store updates within seconds.`, `بدأ ${done} عرض. الموقع هيتحدث خلال ثواني.`) });
        setChosen({});
        setPreview(null);
        setConfirm(false);
        setReason('');
        await load();
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function end(id: string) {
    if (!window.confirm(tx('End this offer and restore the previous price?', 'تنهي العرض وترجع السعر القديم؟'))) return;
    setBusy(true);
    try {
      await adminApiJson('/api/admin/offers', { method: 'POST', body: JSON.stringify({ action: 'end', ids: [id] }) });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
      <div>
        <h3 className="text-base font-black text-gray-950">{tx('Genuine offers', 'العروض الحقيقية')}</h3>
        <p className="mt-1 text-xs text-gray-600">
          {tx('An offer lowers a product’s current selling price. The current price is shown crossed out; you cannot type a different “old price”. Offers show on cards, product pages and the November Offers section, and checkout charges the new price.',
            'العرض بيقلل سعر البيع الحالي للمنتج. السعر الحالي بيظهر متشطب، ومينفعش تكتب "سعر قديم" مختلف. العروض بتظهر في الكروت وصفحة المنتج وقسم عروض نوفمبر، والدفع بيكون بالسعر الجديد.')}
        </p>
      </div>

      {active.length ? (
        <div>
          <p className="text-sm font-bold text-gray-800">{tx('Active offers', 'العروض الحالية')}</p>
          <ul className="mt-1 space-y-1">
            {active.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded border border-gray-200 px-2 py-1 text-sm">
                <span className="flex-1">{p.brand} {p.model}</span>
                <span className="text-gray-500 line-through">{Number(p.old_price_egp).toLocaleString()}</span>
                <span className="font-bold">{Number(p.price).toLocaleString()} EGP</span>
                {p.kind === 'reference' ? (
                  <span className="text-xs text-gray-500">{tx('Regular-price comparison', 'مقارنة بالسعر المعتاد')}</span>
                ) : (
                  <button type="button" className="text-xs text-red-600" disabled={busy} onClick={() => void end(p.id)}>{tx('End offer', 'إنهاء العرض')}</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-gray-500">{tx('No active offers. The Offers section and offer banners stay hidden until you start one.', 'مفيش عروض حالية. قسم العروض وبانرات العروض مخفية لحد ما تبدأ عرض.')}</p>
      )}

      <div className="space-y-2">
        <p className="text-sm font-bold text-gray-800">{tx('Start new offers', 'ابدأ عروض جديدة')}</p>
        <input className="input-field w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search a priced product…', 'دور على منتج عليه سعر…')} />
        {list.length ? (
          <ul className="max-h-48 overflow-auto">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1 text-start text-sm hover:bg-gray-50" onClick={() => { setChosen({ ...chosen, [p.id]: '' }); setPreview(null); }}>
                  {p.image ? <img src={p.image} alt="" className="h-7 w-7 rounded object-contain" /> : null}
                  <span className="flex-1">{p.brand} {p.model}</span>
                  <span className="text-xs text-gray-500">{Number(p.price).toLocaleString()} EGP</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {items.length ? (
          <ul className="space-y-1">
            {items.map(({ id }) => {
              const p = byId.get(id);
              return (
                <li key={id} className="flex flex-wrap items-center gap-2 rounded border border-gray-200 px-2 py-1 text-sm">
                  <span className="flex-1">{p ? `${p.brand} ${p.model}` : id}</span>
                  <span className="text-xs text-gray-500">{tx('now', 'دلوقتي')} {p ? Number(p.price).toLocaleString() : '?'} EGP →</span>
                  <input className="input-field w-28 py-1" inputMode="decimal" value={chosen[id]} placeholder={tx('Sale price', 'سعر العرض')}
                    onChange={(e) => { setChosen({ ...chosen, [id]: e.target.value }); setPreview(null); }} />
                  <button type="button" className="text-xs text-red-600" onClick={() => { const n = { ...chosen }; delete n[id]; setChosen(n); setPreview(null); }}>{tx('Remove', 'شيل')}</button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {items.length ? (
          <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy || items.some((i) => !(i.sale_price > 0))} onClick={() => void run('preview')}>
            {tx('Preview offers', 'معاينة العروض')}
          </button>
        ) : null}
      </div>

      {preview ? (
        <div className="space-y-2">
          <table className="w-full text-sm">
            <thead><tr className="text-start text-xs text-gray-500"><th className="text-start">{tx('Product', 'المنتج')}</th><th>{tx('Was', 'كان')}</th><th>{tx('Now', 'دلوقتي')}</th><th>{tx('Saving', 'التوفير')}</th><th>{tx('Stock', 'المخزون')}</th></tr></thead>
            <tbody>
              {preview.map((r) => (
                <tr key={r.id} className={r.problems.length ? 'bg-red-50' : ''}>
                  <td>{r.name}{r.problems.length ? <span className="block text-xs text-red-700">{r.problems.join('; ')}</span> : null}</td>
                  <td className="text-center line-through">{r.previous_price.toLocaleString()}</td>
                  <td className="text-center font-bold">{r.sale_price.toLocaleString()}</td>
                  <td className="text-center">{r.saving.toLocaleString()} ({r.percent}%)</td>
                  <td className="text-center">{r.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs font-semibold text-amber-700">{preview[0]?.margin_note}</p>
          <textarea className="input-field w-full" rows={2} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder={tx('Reason / approval (e.g. “November offer approved by owner, 5 Nov”)', 'السبب / الموافقة (مثلاً: عرض نوفمبر بموافقة المالك ٥ نوفمبر)')} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1" />
            {tx('I confirm the crossed-out prices are the real current selling prices and the new prices are real reductions customers will pay.',
              'أؤكد إن الأسعار المتشطبة هي أسعار البيع الحقيقية الحالية، والأسعار الجديدة تخفيض حقيقي هيدفعه العميل.')}
          </label>
          <button type="button" className="btn-primary" disabled={busy || !confirm || reason.trim().length < 5 || preview.some((r) => r.problems.length)} onClick={() => void run('apply')}>
            {tx('Start these offers', 'ابدأ العروض دي')}
          </button>
        </div>
      ) : null}

      {msg ? <p className={`text-sm font-semibold ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.text}</p> : null}

      <MarketComparisonReview ar={ar} />
      <RegularPriceReview ar={ar} onChanged={() => void load()} />
    </div>
  );
}
