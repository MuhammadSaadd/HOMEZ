'use client';

/* eslint-disable @next/next/no-img-element */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';

type Cmp = { retailer: string; url: string; price: number; observed_at: string; enabled: boolean; valid: boolean; draft?: boolean; note: string; decided_by: string; savings_egp: number; savings_pct: number };
type Row = {
  id: string; sku: string; brand: string; model: string; name_en: string; name_ar: string; image: string | null; price: number;
  comparison: Cmp | null; live: boolean; research: { status: string; reason: string; evidence_count: number } | null;
};
type Overview = { published: number; saved: number; live: number; disabled: number; without: number };
type Obs = { source: string; url: string; title: string; price: number | null; available: boolean | null; observed_at: string; status: string; reasons: string[]; method: string };

const FILTERS: [string, string, string][] = [
  ['all', 'All', 'الكل'], ['live', 'Shown', 'ظاهر'], ['disabled', 'Disabled', 'متوقف'], ['without', 'No reference', 'بدون مرجع'],
];
const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Static Price Comparisons: fixed market snapshots (one observed Egyptian retailer price per product, with its true
 * observation date). Nothing researches or expires automatically; the owner enables, disables, edits or deletes them.
 * Retailer names and URLs are visible here only (owner); customers see "market reference" without competitor names.
 */
export default function PriceIntelligencePanel({ ar, onOpenOffers }: { ar: boolean; onOpenOffers?: () => void }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [rows, setRows] = useState<Row[]>([]);
  const [ov, setOv] = useState<Overview | null>(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<Obs[]>([]);
  const [ev, setEv] = useState({ url: '', price: '', date: today(), note: '', confirm: false });
  const [refType, setRefType] = useState<'market' | 'former'>('market');

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ rows: Row[]; overview: Overview }>('/api/admin/price-intel');
      setRows(r.rows); setOv(r.overview);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(action: string, extra: Record<string, unknown>, label: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await adminApiJson<Record<string, unknown>>('/api/admin/price-intel', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
      const parts = ['changed', 'skipped'].filter((k) => k in r).map((k) => `${k}: ${String(r[k])}`);
      if (r.draft === true) parts.push(tx('saved as hidden draft', 'اتحفظ كمسودة مخفية'));
      else if (r.published === false && r.eligible === false) parts.push(tx('saved but hidden: saving is below 5%', 'اتحفظ بس مخفي: التوفير أقل من 5%'));
      else if (r.published === true) parts.push(tx('published', 'اتنشر'));
      setMsg({ ok: true, text: `${label} ✓ ${parts.join(' · ')}` });
      await load();
      return true;
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); return false; }
    finally { setBusy(false); }
  }
  async function toggleOpen(r: Row) {
    if (open === r.id) { setOpen(null); return; }
    setOpen(r.id);
    setEv({ url: r.comparison?.url ?? '', price: r.comparison ? String(r.comparison.price) : '', date: r.comparison?.observed_at.slice(0, 10) ?? today(), note: '', confirm: false });
    try { const res = await adminApiJson<{ observations: Obs[] }>(`/api/admin/price-intel?product=${r.id}`); setEvidence(res.observations); } catch { setEvidence([]); }
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (filter === 'all' || (filter === 'live' && r.live) || (filter === 'disabled' && r.comparison && !r.comparison.enabled) || (filter === 'without' && !r.comparison))
      && (!s || `${r.brand} ${r.model} ${r.sku} ${r.name_en} ${r.name_ar}`.toLowerCase().includes(s)));
  }, [rows, filter, q]);
  const count = (k: string) => rows.filter((r) => k === 'all' || (k === 'live' && r.live) || (k === 'disabled' && r.comparison && !r.comparison.enabled) || (k === 'without' && !r.comparison)).length;

  function exportCsv() {
    const head = ['sku', 'brand', 'model', 'name_en', 'homex_price_egp', 'shown', 'reference_price_egp', 'savings_egp', 'savings_pct', 'observed_date', 'retailer', 'source_url', 'note', 'research_status', 'research_reason'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [r.sku, r.brand, r.model, r.name_en, r.price, r.live ? 'yes' : 'no', r.comparison?.price, r.comparison?.savings_egp, r.comparison?.savings_pct,
      r.comparison?.observed_at.slice(0, 10), r.comparison?.retailer, r.comparison?.url, r.comparison?.note, r.research?.status, r.research?.reason].map(esc).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `homex-static-price-comparisons-${today()}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  const card = (label: string, value: string | number, tone = 'text-gray-900') => (
    <div className="rounded-lg border border-gray-200 bg-white p-3"><p className="text-[11px] font-semibold uppercase text-gray-500">{label}</p><p className={`mt-1 text-xl font-black ${tone}`}>{value}</p></div>
  );
  const allShownSelected = shown.length > 0 && shown.every((r) => sel.has(r.id));

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-600">
        {tx('Each saved comparison is a fixed market snapshot: one verified price for the exact same model at an Egyptian retailer, with the date it was observed. Snapshots never change or expire on their own and selling prices are never touched. Turn them on or off here; disabled snapshots are kept so the campaign can be switched back on. Only savings of at least 5% are ever shown to customers.',
          'كل مقارنة محفوظة هي لقطة ثابتة لسعر نفس الموديل عند متجر مصري بتاريخ تسجيله. اللقطات مش بتتغير ولا بتنتهي لوحدها، وأسعار البيع مش بتتلمس. شغّلها أو وقّفها من هنا، والمتوقف بيفضل محفوظ عشان ترجعه وقت ما تحب.')}
      </p>
      {ov ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {card(tx('Published products', 'منتجات منشورة'), ov.published)}
          {card(tx('Saved comparisons', 'مقارنات محفوظة'), ov.saved)}
          {card(tx('Shown on store', 'ظاهرة في المتجر'), ov.live, 'text-green-700')}
          {card(tx('Disabled', 'متوقفة'), ov.disabled, 'text-amber-700')}
          {card(tx('No reference', 'بدون مرجع'), ov.without)}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('set_enabled', { all: true, enabled: true }, tx('All saved comparisons enabled', 'تم تشغيل كل المقارنات'))}>{tx('Enable all saved', 'تشغيل كل المحفوظ')}</button>
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('set_enabled', { all: true, enabled: false }, tx('All comparisons disabled', 'تم إيقاف كل المقارنات'))}>{tx('Disable all', 'إيقاف الكل')}</button>
        <span className="mx-1 h-5 w-px bg-gray-300" />
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy || !sel.size} onClick={() => void act('set_enabled', { ids: Array.from(sel), enabled: true }, tx('Selected enabled', 'تم تشغيل المحدد')).then((ok) => ok && setSel(new Set()))}>{tx(`Enable selected (${sel.size})`, `تشغيل المحدد (${sel.size})`)}</button>
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy || !sel.size} onClick={() => void act('set_enabled', { ids: Array.from(sel), enabled: false }, tx('Selected disabled', 'تم إيقاف المحدد')).then((ok) => ok && setSel(new Set()))}>{tx(`Disable selected (${sel.size})`, `إيقاف المحدد (${sel.size})`)}</button>
        <button type="button" className="px-3 py-1.5 text-sm underline" onClick={exportCsv}>{tx('Export price list (CSV)', 'تصدير قائمة الأسعار')}</button>
      </div>
      {msg ? <p className={`text-sm font-semibold ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.text}</p> : null}

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map(([k, en, a]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded border px-2 py-1 text-xs ${filter === k ? 'border-gray-800 font-bold' : 'border-gray-200'}`}>{tx(en, a)} ({count(k)})</button>
        ))}
        <input className="input-field ms-auto w-56 py-1 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search SKU / model', 'بحث بالموديل')} />
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-gray-50 text-gray-600">
            <tr>
              <th className="px-2 py-2"><input type="checkbox" aria-label={tx('Select all shown', 'تحديد الكل')} checked={allShownSelected} onChange={(e) => setSel(e.target.checked ? new Set([...Array.from(sel), ...shown.map((r) => r.id)]) : new Set(Array.from(sel).filter((id) => !shown.some((r) => r.id === id))))} /></th>
              {[tx('Product', 'المنتج'), 'homeX', tx('Reference', 'المرجع'), tx('Save', 'التوفير'), '%', tx('Observed', 'تاريخ التسجيل'), tx('Shown', 'ظاهر'), ''].map((h) => <th key={h} className="px-2 py-2 text-start">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-t border-gray-100 align-top">
                  <td className="px-2 py-1.5"><input type="checkbox" aria-label={r.sku} checked={sel.has(r.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(r.id); else n.delete(r.id); setSel(n); }} /></td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      {r.image ? <img src={r.image} alt="" className="h-8 w-8 rounded object-contain" /> : <span className="h-8 w-8 rounded bg-gray-100" />}
                      <div><p className="font-semibold">{ar && r.name_ar ? r.name_ar : r.name_en}</p><p className="text-gray-500">{r.sku} · {r.model}</p></div>
                    </div>
                  </td>
                  <td className="px-2">{r.price.toLocaleString()}</td>
                  <td className="px-2">{r.comparison ? <><span className="font-semibold">{r.comparison.price.toLocaleString()}</span><span className="block text-gray-500">{r.comparison.retailer}</span></> : <span className="text-gray-400">{r.research?.status ?? '—'}</span>}</td>
                  <td className="px-2 font-semibold text-green-700">{r.comparison ? r.comparison.savings_egp.toLocaleString() : '—'}</td>
                  <td className="px-2">{r.comparison ? `${r.comparison.savings_pct}%` : '—'}</td>
                  <td className="px-2">{day(r.comparison?.observed_at)}</td>
                  <td className="px-2">
                    {r.comparison ? (
                      <label className="flex items-center gap-1">
                        <input type="checkbox" checked={r.comparison.enabled} disabled={busy || (!r.comparison.valid && !r.comparison.enabled)}
                          onChange={(e) => void act('set_enabled', { ids: [r.id], enabled: e.target.checked }, `${r.sku} ${e.target.checked ? tx('enabled', 'اشتغل') : tx('disabled', 'اتوقف')}`)} />
                        {r.comparison.draft ? <span className="font-semibold text-gray-600">{tx('Draft — not published', 'مسودة — مش منشورة')}</span> : null}
                        {!r.comparison.valid && !r.comparison.draft ? <span className="text-red-600">{tx('below 5% minimum — not shown', 'أقل من 5% — مش ظاهر')}</span> : null}
                      </label>
                    ) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-2">
                    <button type="button" className="text-blue-700 underline" onClick={() => void toggleOpen(r)}>{r.comparison ? tx('Evidence / edit', 'الأدلة / تعديل') : tx('Evidence / add', 'الأدلة / إضافة')}</button>
                  </td>
                </tr>
                {open === r.id ? (
                  <tr className="bg-gray-50">
                    <td colSpan={9} className="space-y-2 px-3 py-2">
                      {r.comparison ? (
                        <p><b>{tx('Saved reference', 'المرجع المحفوظ')}:</b> {r.comparison.retailer} · {r.comparison.price.toLocaleString()} EGP · {day(r.comparison.observed_at)} · <a href={r.comparison.url} target="_blank" rel="noopener noreferrer" className="underline">{tx('open source', 'فتح المصدر')}</a>{r.comparison.note ? ` · ${r.comparison.note}` : ''}</p>
                      ) : r.research?.reason ? <p className="text-gray-600"><b>{tx('Research result', 'نتيجة البحث')}:</b> {r.research.reason}</p> : null}
                      {evidence.length ? (
                        <ul className="space-y-1">
                          {evidence.map((o, i) => (
                            <li key={i} className={o.status === 'verified' ? 'text-gray-800' : 'text-gray-500'}>
                              <b>{o.source}</b> {o.price != null ? `${Number(o.price).toLocaleString()} EGP` : ''} · {o.available ? tx('in stock', 'متوفر') : tx('not available', 'غير متوفر')} · {day(o.observed_at)} · {o.status}{o.reasons?.length ? ` (${o.reasons.join('; ')})` : ''} · <a href={o.url} target="_blank" rel="noopener noreferrer" className="underline">{tx('open', 'فتح')}</a>
                              <span className="block text-[11px]">{o.title}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-gray-500">{tx('No stored observations.', 'لا توجد ملاحظات محفوظة.')}</p>}
                      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-2">
                        <b>{r.comparison ? tx('Edit reference', 'تعديل المرجع') : tx('Add reference', 'إضافة مرجع')}:</b>
                        <select className="input-field py-1" value={refType} onChange={(e) => setRefType(e.target.value as 'market' | 'former')} aria-label={tx('Reference type', 'نوع المرجع')}>
                          <option value="market">{tx('External market observation', 'سعر متجر تاني (مرجع سوق)')}</option>
                          <option value="former">{tx('Genuine former homeX price', 'سعر سابق حقيقي لـ homeX')}</option>
                        </select>
                      </div>
                      {refType === 'former' ? (
                        <p className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-900">
                          {tx('A genuine former homeX price is a price homeX actually charged before. It is managed separately in Pricing > Genuine Offers (with its own evidence and labels) and is never mixed with external market references.',
                            'السعر السابق الحقيقي هو سعر homeX باعت بيه قبل كده. بيتدار منفصل من التسعير > العروض الحقيقية، ومش بيتخلط مع مراجع أسعار السوق.')}
                          {onOpenOffers ? <button type="button" className="ms-2 font-semibold underline" onClick={onOpenOffers}>{tx('Open Genuine Offers', 'افتح العروض الحقيقية')}</button> : null}
                        </p>
                      ) : null}
                      <div className={`flex flex-wrap items-center gap-2 ${refType === 'former' ? 'hidden' : ''}`}>
                        <input className="input-field w-72 py-1" placeholder={tx('Retailer product URL (https)', 'رابط المنتج عند المتجر')} value={ev.url} onChange={(e) => setEv({ ...ev, url: e.target.value })} />
                        <input className="input-field w-28 py-1" inputMode="numeric" placeholder={tx('Cash price', 'سعر الكاش')} value={ev.price} onChange={(e) => setEv({ ...ev, price: e.target.value })} />
                        <input type="date" className="input-field py-1" max={today()} value={ev.date} onChange={(e) => setEv({ ...ev, date: e.target.value })} />
                        <input className="input-field w-48 py-1" placeholder={tx('Note (optional)', 'ملاحظة')} value={ev.note} onChange={(e) => setEv({ ...ev, note: e.target.value })} />
                        <label className="flex items-center gap-1"><input type="checkbox" checked={ev.confirm} onChange={(e) => setEv({ ...ev, confirm: e.target.checked })} />{tx('Exact model/variant, new, real cash price on that date', 'نفس الموديل واللون، جديد، سعر كاش حقيقي في التاريخ ده')}</label>
                        <button type="button" className="btn-primary px-3 py-1 text-xs" disabled={busy || !ev.confirm || !ev.url || !ev.price}
                          onClick={() => void act('save_reference', { id: r.id, url: ev.url, price: ev.price, observed_date: ev.date, note: ev.note, confirm: ev.confirm }, tx('Reference saved', 'تم حفظ المرجع')).then((ok) => ok && setEv({ ...ev, confirm: false }))}>
                          {tx('Save & publish', 'حفظ ونشر')}
                        </button>
                        <button type="button" className="btn-outline px-3 py-1 text-xs" disabled={busy || !ev.price}
                          onClick={() => void act('save_reference', { id: r.id, url: ev.url, price: ev.price, observed_date: ev.date, note: ev.note, draft: true }, tx('Draft saved', 'اتحفظت المسودة'))}>
                          {tx('Save as hidden draft', 'حفظ كمسودة مخفية')}
                        </button>
                        {r.comparison ? (
                          <button type="button" className="px-2 py-1 text-xs text-red-600 underline" disabled={busy}
                            onClick={() => { if (window.confirm(tx(`Delete the saved reference for ${r.sku}? (Disable keeps it; delete removes it.)`, `مسح المرجع المحفوظ لـ ${r.sku}؟`))) void act('delete_reference', { id: r.id }, tx('Reference deleted', 'تم مسح المرجع')).then(() => setOpen(null)); }}>
                            {tx('Delete reference', 'مسح المرجع')}
                          </button>
                        ) : null}
                      </div>
                      {refType === 'market' && Number(String(ev.price).replace(/,/g, '')) > 0 ? (() => {
                        const refP = Math.round(Number(String(ev.price).replace(/,/g, '')));
                        const diff = refP - Math.round(r.price);
                        const pct = refP > 0 ? (diff / refP) * 100 : 0;
                        const ok = diff > 0 && pct >= 5;
                        return (
                          <div className="rounded border border-gray-200 bg-white p-2">
                            <p className="text-[11px] font-semibold uppercase text-gray-500">{tx('Public preview', 'معاينة للعميل')}</p>
                            {ok ? (
                              <p className="mt-1"><span className="text-base font-black">{r.price.toLocaleString()} EGP</span>
                                <span className="ms-2 text-gray-500 line-through">{tx('Market reference', 'السعر المرجعي في السوق')} {refP.toLocaleString()} EGP</span>
                                <span className="ms-2 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{Math.floor(pct)}% {tx('less', 'أقل')}</span>
                                <span className="ms-2 font-semibold text-red-700">{tx('Save', 'وفّر')} {diff.toLocaleString()} EGP</span>
                                <span className="block text-[11px] text-gray-500">{tx(`Compared with a market listing for the same model observed on ${ev.date || '-'}. Not a previous homeX price.`, `مقارنة بسعر نفس الموديل في السوق بتاريخ ${ev.date || '-'}. ده مش سعر سابق لـ homeX.`)}</span></p>
                            ) : (
                              <p className="mt-1 text-gray-600">{tx(`Not shown to customers: saving is ${diff.toLocaleString()} EGP (${pct.toFixed(2)}%). A market reference is shown only when homeX is at least 5% cheaper.`, `مش هيظهر للعميل: التوفير ${diff.toLocaleString()} ج.م (${pct.toFixed(2)}%). المرجع بيظهر بس لو homeX أرخص بـ 5% على الأقل.`)}</p>
                            )}
                            <p className="mt-1 text-[11px] text-gray-500">{tx('Exact saving', 'التوفير بالظبط')}: {diff.toLocaleString()} EGP · {pct.toFixed(2)}%</p>
                          </div>
                        );
                      })() : null}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
