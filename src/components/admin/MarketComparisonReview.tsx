'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';

type Obs = { retailer: string; url: string; price: number; observed_at: string };
type Row = {
  id: string; sku: string; brand: string; model: string; homex_price: number | null; retailer: string; url: string; price: number; observed_at: string;
  observations: Obs[]; flags: string[]; approval: 'pending' | 'approved' | 'rejected'; enabled: boolean; difference: number | null; percent: number | null;
  displayable: boolean; has_offer: boolean;
};
type Filter = 'pending' | 'live' | 'other' | 'all';

/**
 * Market comparisons: verified external retailer prices (2B, B.TECH, Amazon.eg, Noon, Cairo Sales). They are shown as
 * "At <retailer>" with the check date — never as a former homeX price — and only after the owner approves them.
 */
export default function MarketComparisonReview({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [rows, setRows] = useState<Row[]>([]);
  const [maxAge, setMaxAge] = useState(14);
  const [filter, setFilter] = useState<Filter>('pending');
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [edit, setEdit] = useState<Record<string, { price?: string; url?: string; observed_at?: string }>>({});
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ market: Row[]; max_age_days: number }>('/api/admin/offers?view=market');
      setRows((r.market ?? []).sort((a, b) => `${a.brand}${a.model}`.localeCompare(`${b.brand}${b.model}`)));
      setMaxAge(r.max_age_days ?? 14);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const live = (r: Row) => r.approval === 'approved' && r.enabled;
  const shown = useMemo(() => rows.filter((r) => (filter === 'all' ? true : filter === 'pending' ? r.approval === 'pending' : filter === 'live' ? live(r) : !live(r) && r.approval !== 'pending')), [rows, filter]);
  const chosen = rows.filter((r) => sel[r.id]);

  async function act(action: 'market_approve' | 'market_disable' | 'market_reject') {
    setBusy(true);
    setMsg(null);
    try {
      const items = chosen.map((r) => ({ id: r.id, ...(edit[r.id]?.price ? { price: Number(edit[r.id].price!.replace(/,/g, '')) } : {}), ...(edit[r.id]?.url ? { url: edit[r.id].url } : {}), ...(edit[r.id]?.observed_at ? { observed_at: edit[r.id].observed_at } : {}) }));
      const r = await adminApiJson<{ results: { ok: boolean; sku: string; error?: string }[] }>('/api/admin/offers', { method: 'POST', body: JSON.stringify({ action, items, confirm, note }) });
      const bad = r.results.filter((x) => !x.ok);
      setMsg({ ok: !bad.length, text: `${r.results.length - bad.length} ${tx('updated', 'اتحدث')}${bad.length ? ` — ${bad.map((b) => `${b.sku}: ${b.error}`).join('; ')}` : ''}` });
      setSel({});
      setEdit({});
      setConfirm(false);
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
    } finally {
      setBusy(false);
    }
  }

  const status = (r: Row) => (live(r) ? (r.displayable ? tx('Live', 'ظاهر') : tx('Approved, not shown', 'معتمد، مش ظاهر'))
    : r.approval === 'approved' ? tx('Hidden', 'مخفي') : r.approval === 'rejected' ? tx('Rejected', 'مرفوض') : tx('Pending', 'منتظر'));

  return (
    <details className="rounded-lg border border-gray-200 p-3" open>
      <summary className="cursor-pointer text-sm font-bold text-gray-800">
        {tx('Market price comparisons', 'مقارنة بأسعار السوق')} ({rows.filter((r) => r.approval === 'pending').length} {tx('pending', 'منتظر')}, {rows.filter(live).length} {tx('live', 'ظاهر')})
      </summary>
      <p className="mt-2 text-xs text-gray-600">
        {tx(`Verified prices of the same model at 2B, B.TECH, Amazon.eg, Noon or Cairo Sales. Customers see “At B.TECH 550 EGP · 121 EGP less (22%)” with the check date and a link — never as a former homeX price. Shown only when homeX is cheaper and the check is under ${maxAge} days old. Large differences (over 30%) need extra care: confirm model, contents and stock. Open each link before approving.`,
          `أسعار نفس الموديل في 2B وB.TECH وأمازون ونون وكايرو سيلز. العميل بيشوف "في B.TECH ‏550 ج.م · أقل بـ 121 (22%)" مع تاريخ المراجعة ورابط — ومش كسعر قديم لـ homeX. بتظهر بس لو homeX أرخص والمراجعة أحدث من ${maxAge} يوم. الفرق الكبير (أكتر من 30%) محتاج تأكيد الموديل والمحتويات والتوفر. افتح كل رابط قبل الاعتماد.`)}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(['pending', 'live', 'other', 'all'] as Filter[]).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded border px-2 py-1 text-xs ${filter === f ? 'border-gray-800 font-bold' : 'border-gray-200'}`}>
            {{ pending: tx('Pending', 'منتظر'), live: tx('Live', 'ظاهر'), other: tx('Hidden / rejected', 'مخفي / مرفوض'), all: tx('All', 'الكل') }[f]}
          </button>
        ))}
        <button type="button" className="text-xs underline" onClick={() => setSel(Object.fromEntries(shown.map((r) => [r.id, true])))}>{tx('Select shown', 'اختار الظاهر')}</button>
      </div>
      <div className="mt-2 max-h-96 overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-white text-gray-500">
            <tr><th /><th className="text-start">{tx('Product', 'المنتج')}</th><th>homeX</th><th>{tx('Retailer price', 'سعر المتجر')}</th><th>{tx('Checked', 'اتراجع')}</th><th>{tx('Diff', 'الفرق')}</th><th>{tx('Status', 'الحالة')}</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={`border-t border-gray-100 align-top ${r.flags?.length ? 'bg-amber-50' : ''}`}>
                <td><input type="checkbox" checked={!!sel[r.id]} onChange={(e) => setSel({ ...sel, [r.id]: e.target.checked })} aria-label={r.sku} /></td>
                <td className="py-1">
                  {r.brand} {r.model}
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="block text-blue-700 underline">{r.retailer}</a>
                  {r.observations?.length > 1 ? <span className="block text-gray-500">{r.observations.map((o) => `${o.retailer} ${o.price.toLocaleString()}`).join(' · ')}</span> : null}
                  {r.flags?.length ? <span className="block text-amber-800">{r.flags.join('; ')}</span> : null}
                </td>
                <td className="text-center">{r.homex_price?.toLocaleString() ?? '—'}</td>
                <td className="text-center">
                  <input className="w-20 rounded border border-gray-200 px-1 py-0.5 text-center" inputMode="numeric" value={edit[r.id]?.price ?? String(r.price)}
                    onChange={(e) => setEdit({ ...edit, [r.id]: { ...edit[r.id], price: e.target.value } })} />
                </td>
                <td className="text-center">
                  <input type="date" className="rounded border border-gray-200 px-1 py-0.5" value={edit[r.id]?.observed_at ?? r.observed_at.slice(0, 10)}
                    max={new Date().toISOString().slice(0, 10)} onChange={(e) => setEdit({ ...edit, [r.id]: { ...edit[r.id], observed_at: e.target.value } })} />
                </td>
                <td className="text-center">{r.difference != null ? `${r.difference.toLocaleString()} (${r.percent}%)` : tx('not valid', 'غير صالح')}</td>
                <td className="text-center">{status(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {chosen.length ? (
        <div className="mt-3 space-y-2 rounded border border-gray-200 bg-gray-50 p-2">
          <p className="text-sm font-semibold">{chosen.length} {tx('selected', 'مختار')}</p>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5" />
            {tx('I opened each listing: same brand, model and variant, new condition, in stock, and the price is the current cash price.',
              'فتحت كل رابط: نفس الماركة والموديل واللون، جديد، متوفر، والسعر هو سعر الكاش الحالي.')}
          </label>
          <input className="input-field w-full py-1 text-sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx('Note (optional, e.g. reason for rejecting)', 'ملاحظة (اختياري)')} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy || !confirm} onClick={() => void act('market_approve')}>{tx('Approve & show', 'اعتماد وإظهار')}</button>
            <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('market_disable')}>{tx('Hide', 'إخفاء')}</button>
            <button type="button" className="px-3 py-1.5 text-sm text-red-600" disabled={busy} onClick={() => void act('market_reject')}>{tx('Reject', 'رفض')}</button>
          </div>
        </div>
      ) : null}
      {msg ? <p className={`mt-2 text-xs font-semibold ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.text}</p> : null}
    </details>
  );
}
