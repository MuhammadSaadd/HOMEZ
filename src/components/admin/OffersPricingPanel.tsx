'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';
import type { ColorPriceRow, OfferType, PlannedRow, PricingEdit, PricingRow } from '@/lib/offersPricing';

type Result = { id: string; sku: string; row?: number; ok: boolean; error?: string; changes?: number };
type Preview = { plan: PlannedRow[]; edits: PricingEdit[]; source: 'editor' | 'excel'; rowErrors?: { row: number; error: string }[]; unchanged?: number };

const PAGE = 15;
const FILTERS = [
  ['all', 'All', 'الكل'], ['active', 'Active', 'ظاهر'], ['disabled', 'Disabled', 'متوقف'], ['none', 'No reference', 'بدون مرجع'],
  ['market', 'Market comparison', 'مقارنة سوق'], ['discount', 'homeX discount', 'خصم homeX'],
] as const;
const egp = (n: number | null | undefined) => (n ? `${n.toLocaleString('en-US')} EGP` : '—');
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Offers & Pricing (owner): one table for homeX selling prices, external market comparisons and genuine homeX
 * discounts, with an Excel download → edit → upload workflow. Every write goes through a server-side preview first.
 * Products sold in colors: each color has its own price and offers; the editor works on one color at a time.
 */
export default function OffersPricingPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [rows, setRows] = useState<PricingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  /** The color being edited (products sold in colors), else null. */
  const [subject, setSubject] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await adminApiJson<{ rows: PricingRow[] }>('/api/admin/offers-pricing')).rows); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    discount: rows.filter((r) => r.shown === 'DISCOUNT').length,
    market: rows.filter((r) => r.shown === 'MARKET').length,
    disabled: rows.filter((r) => r.shown === 'NONE' && (r.market || r.discount)).length,
    none: rows.filter((r) => !r.market && !r.discount).length,
  }), [rows]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'active' && r.shown === 'NONE') return false;
      if (filter === 'disabled' && !(r.shown === 'NONE' && (r.market || r.discount))) return false;
      if (filter === 'none' && (r.market || r.discount)) return false;
      if (filter === 'market' && !r.market) return false;
      if (filter === 'discount' && !r.discount) return false;
      return !s || `${r.sku} ${r.brand} ${r.model} ${r.name}`.toLowerCase().includes(s);
    });
  }, [rows, filter, q]);
  useEffect(() => { setPage(0); }, [filter, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const view = filtered.slice(page * PAGE, page * PAGE + PAGE);

  async function runPreview(edits: PricingEdit[], source: 'editor' | 'excel') {
    setBusy(true); setMsg(null); setResults(null);
    try {
      const r = await adminApiJson<{ plan: PlannedRow[] }>('/api/admin/offers-pricing', { method: 'POST', body: JSON.stringify({ action: 'preview', edits }) });
      const plan = r.plan.filter((p) => p.changes.length || p.errors.length);
      if (!plan.length) setMsg({ ok: true, text: tx('Nothing to change.', 'مفيش تغييرات.') });
      else setPreview({ plan, edits, source });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }

  async function apply() {
    if (!preview) return;
    setBusy(true); setMsg(null);
    try {
      const okIds = new Set(preview.plan.filter((p) => !p.errors.length && p.changes.length).map((p) => `${p.id}|${p.variant_id ?? ''}|${p.row ?? ''}`));
      const edits = preview.edits.filter((e) => okIds.has(`${e.id}|${e.variant_id ?? ''}|${e.row ?? ''}`));
      if (!edits.length) { setMsg({ ok: false, text: tx('No valid rows to apply.', 'مفيش صفوف سليمة للتطبيق.') }); return; }
      const r = await adminApiJson<{ results: Result[]; applied: number; failed: number }>('/api/admin/offers-pricing',
        { method: 'POST', body: JSON.stringify({ action: 'apply', confirm: true, source: preview.source, edits }) });
      const skipped = preview.plan.filter((p) => p.errors.length).map((p) => ({ id: p.id, sku: p.sku, row: p.row, ok: false, error: p.errors.join(' ') }));
      setResults([...r.results, ...skipped]);
      setMsg({ ok: r.failed === 0, text: tx(`Saved ${r.applied} product(s)${r.failed ? `, ${r.failed} failed` : ''}${skipped.length ? `, ${skipped.length} skipped (errors)` : ''}.`, `اتحفظ ${r.applied}${r.failed ? `، فشل ${r.failed}` : ''}${skipped.length ? `، اتخطّى ${skipped.length}` : ''}.`) });
      setPreview(null); setOpen(null); setSel(new Set());
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }

  async function download() {
    setBusy(true); setMsg(null);
    try {
      const res = await adminFetch('/api/admin/offers-pricing/excel');
      if (!res.ok) throw new Error(tx('Could not create the Excel file.', 'مقدرناش نعمل ملف الإكسل.'));
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `homeX-prices-offers-${today()}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }

  async function upload(file: File) {
    setBusy(true); setMsg(null); setResults(null);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error(tx('Choose the .xlsx file downloaded from here.', 'اختار ملف ‎.xlsx‎ اللي نزلته من هنا.'));
      if (file.size > 3 * 1024 * 1024) throw new Error(tx('File too large (max 3 MB).', 'الملف كبير (الحد 3 ميجا).'));
      const res = await adminFetch('/api/admin/offers-pricing/excel', { method: 'POST', body: file, headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
      const j = await res.json() as { ok: boolean; error?: string; plan: PlannedRow[]; edits: PricingEdit[]; row_errors: { row: number; error: string }[]; unchanged: number };
      if (!res.ok || !j.ok) throw new Error(j.error || 'Upload failed.');
      if (!j.plan.length && !j.row_errors.length) setMsg({ ok: true, text: tx(`No changes found (${j.unchanged} rows unchanged).`, `مفيش تغييرات (${j.unchanged} صف زي ما هو).`) });
      else setPreview({ plan: j.plan, edits: j.edits, source: 'excel', rowErrors: j.row_errors, unchanged: j.unchanged });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  /** Loads one product (or one of its colors) into the editor form. */
  function fillForm(o: PricingRow | ColorPriceRow) {
    setForm({
      price: String(o.price ?? ''), type: o.type, enabled: o.enabled ? '1' : '',
      market_price: String(o.market?.price ?? ''), url: o.market?.url ?? '', observed_date: o.market?.observed_date ?? '',
      previous_price: String(o.discount?.regular ?? ''), discount_since: o.discount?.since ?? '', discount_evidence: o.discount?.evidence ?? '',
    });
  }
  function openEditor(r: PricingRow, variantId?: string) {
    if (open === r.id && (variantId === undefined || variantId === subject)) { setOpen(null); return; }
    setOpen(r.id);
    const c = r.colors?.length ? r.colors.find((x) => x.variant_id === variantId) ?? r.colors[0] : null;
    setSubject(c?.variant_id ?? null);
    fillForm(c ?? r);
  }
  function pickColor(r: PricingRow, variantId: string) {
    const c = r.colors?.find((x) => x.variant_id === variantId);
    if (!c) return;
    setSubject(variantId);
    fillForm(c);
  }
  /** One edit: the product's, or the selected color's (its own price and offers). */
  function editorEdit(r: PricingRow): PricingEdit {
    const n = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/[,\s]/g, '')));
    const t = (v: string) => (v.trim() === '' ? undefined : v.trim());
    const c = subject ? r.colors?.find((x) => x.variant_id === subject) : undefined;
    return {
      id: r.id, ...(c ? { variant_id: c.variant_id } : {}), version: c ? c.version : r.version,
      price: n(form.price), type: form.type as OfferType, enabled: form.enabled === '1',
      market_price: form.market_price.trim().toUpperCase() === 'CLEAR' ? null : n(form.market_price), url: t(form.url), observed_date: t(form.observed_date),
      previous_price: form.previous_price.trim().toUpperCase() === 'CLEAR' ? null : n(form.previous_price), discount_since: t(form.discount_since), discount_evidence: t(form.discount_evidence),
    };
  }
  /** Bulk offer switch; for a product sold in colors it applies to each of its colors. */
  function bulk(type: OfferType, enabled: boolean) {
    const edits = rows.filter((r) => sel.has(r.id)).flatMap((r): PricingEdit[] => (r.colors?.length
      ? r.colors.map((c) => ({ id: r.id, variant_id: c.variant_id, version: c.version, type, enabled }))
      : [{ id: r.id, version: r.version, type, enabled }]));
    if (edits.length) void runPreview(edits, 'editor');
  }
  const statusCell = (o: PricingRow | ColorPriceRow) => (o.shown !== 'NONE'
    ? <span className="rounded-full bg-green-50 px-2 py-0.5 font-bold text-green-800">{tx('Shown', 'ظاهر')}</span>
    : o.market || o.discount ? <span className="rounded-full bg-gray-100 px-2 py-0.5 font-bold text-gray-600" title={o.hidden_reason}>{o.hidden_reason ? tx('Hidden (<5%)', 'مخفي (<5%)') : tx('Disabled', 'متوقف')}</span>
      : <span className="text-gray-400">—</span>);
  const refOf = (o: PricingRow | ColorPriceRow) => (o.type === 'DISCOUNT' ? o.discount?.regular : o.type === 'MARKET' ? o.market?.price : null);

  const typeLabel = (t: OfferType) => (t === 'MARKET' ? tx('Market comparison', 'مقارنة سوق') : t === 'DISCOUNT' ? tx('homeX discount', 'خصم homeX') : tx('None', 'لا يوجد'));
  const input = 'w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm';
  const allOnPage = view.length > 0 && view.every((r) => sel.has(r.id));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[[tx('homeX discounts shown', 'خصومات ظاهرة'), counts.discount], [tx('Market comparisons shown', 'مقارنات ظاهرة'), counts.market],
          [tx('Saved but disabled', 'محفوظ ومتوقف'), counts.disabled], [tx('No reference', 'بدون مرجع'), counts.none]].map(([l, v]) => (
          <div key={String(l)} className="rounded-lg border border-gray-200 px-3 py-2"><p className="text-[11px] font-semibold text-gray-500">{l}</p><p className="text-lg font-black text-gray-900">{v}</p></div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search SKU, brand or model…', 'دوّر بالكود أو الماركة أو الموديل…')} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-xs" aria-label={tx('Search products', 'بحث')} />
        <button type="button" onClick={() => void download()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><Download size={15} aria-hidden /> {tx('Download Excel', 'تنزيل إكسل')}</button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><Upload size={15} aria-hidden /> {tx('Upload Excel', 'رفع إكسل')}</button>
        <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Filter', 'فلتر')}>
        {FILTERS.map(([k, en, a]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${filter === k ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>{ar ? a : en}</button>
        ))}
      </div>

      {sel.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs font-bold">
          <span>{sel.size} {tx('selected', 'محدد')}</span>
          <button type="button" disabled={busy} onClick={() => bulk('MARKET', true)} className="rounded border border-gray-300 bg-white px-2 py-1">{tx('Show market comparison', 'إظهار مقارنة السوق')}</button>
          <button type="button" disabled={busy} onClick={() => bulk('DISCOUNT', true)} className="rounded border border-gray-300 bg-white px-2 py-1">{tx('Show homeX discount', 'إظهار خصم homeX')}</button>
          <button type="button" disabled={busy} onClick={() => bulk('NONE', false)} className="rounded border border-gray-300 bg-white px-2 py-1">{tx('Disable offers', 'إيقاف العروض')}</button>
          <button type="button" onClick={() => setSel(new Set())} className="ms-auto text-gray-500 underline">{tx('Clear', 'مسح')}</button>
        </div>
      ) : null}

      {msg ? <p role="status" className={`rounded-lg px-3 py-2 text-sm font-semibold ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p> : null}

      {preview ? (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50/40 p-3">
          <p className="text-sm font-black text-gray-900">{tx('Review changes before saving', 'راجع التغييرات قبل الحفظ')}</p>
          <p className="mb-2 text-xs text-gray-600">
            {tx(`${preview.plan.filter((p) => !p.errors.length).length} product(s) ready · ${preview.plan.filter((p) => p.errors.length).length + (preview.rowErrors?.length ?? 0)} with errors (will be skipped)`, `${preview.plan.filter((p) => !p.errors.length).length} جاهز · ${preview.plan.filter((p) => p.errors.length).length + (preview.rowErrors?.length ?? 0)} فيه أخطاء (هيتخطّى)`)}
            {preview.unchanged ? tx(` · ${preview.unchanged} unchanged`, ` · ${preview.unchanged} من غير تغيير`) : ''}
          </p>
          <div className="max-h-96 overflow-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="sticky top-0 bg-gray-50 text-start text-gray-500"><tr>
                <th className="px-2 py-1.5 text-start">{tx('Product', 'المنتج')}</th><th className="px-2 py-1.5 text-start">{tx('Changed field', 'الحقل')}</th>
                <th className="px-2 py-1.5 text-start">{tx('Current', 'الحالي')}</th><th className="px-2 py-1.5 text-start">{tx('New', 'الجديد')}</th><th className="px-2 py-1.5 text-start">{tx('Validation', 'التحقق')}</th>
              </tr></thead>
              <tbody>
                {preview.rowErrors?.map((r) => (
                  <tr key={`re${r.row}`} className="border-t border-gray-100 bg-red-50/50"><td className="px-2 py-1.5">{tx('Row', 'صف')} {r.row}</td><td colSpan={3} /><td className="px-2 py-1.5 font-semibold text-red-700">{r.error}</td></tr>
                ))}
                {preview.plan.map((p) => (
                  <Fragment key={`${p.id}${p.variant_id ?? ''}${p.row ?? ''}`}>
                    {(p.changes.length ? p.changes : [{ field: '—', from: '', to: '' }]).map((c, i) => (
                      <tr key={i} className={`border-t border-gray-100 ${p.errors.length ? 'bg-red-50/50' : ''}`}>
                        {i === 0 ? <td rowSpan={Math.max(1, p.changes.length)} className="px-2 py-1.5 align-top"><span className="font-bold">{p.name}</span><span className="block text-gray-500">{p.sku}{p.row ? ` · ${tx('row', 'صف')} ${p.row}` : ''}</span></td> : null}
                        <td className="px-2 py-1.5">{c.field}</td><td className="max-w-[180px] truncate px-2 py-1.5 text-gray-500" title={c.from}>{c.from}</td><td className="max-w-[180px] truncate px-2 py-1.5 font-semibold" title={c.to}>{c.to}</td>
                        {i === 0 ? <td rowSpan={Math.max(1, p.changes.length)} className="px-2 py-1.5 align-top">
                          {p.errors.map((e) => <span key={e} className="block font-semibold text-red-700">✕ {e}</span>)}
                          {p.warnings.map((w) => <span key={w} className="block text-amber-700">! {w}</span>)}
                          {!p.errors.length && !p.warnings.length ? <span className="text-green-700">✓</span> : null}
                        </td> : null}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy || !preview.plan.some((p) => !p.errors.length && p.changes.length)} onClick={() => void apply()} className="btn-primary disabled:opacity-50">{tx('Confirm and save valid rows', 'تأكيد وحفظ الصفوف السليمة')}</button>
            <button type="button" disabled={busy} onClick={() => setPreview(null)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-bold text-gray-700">{tx('Cancel', 'إلغاء')}</button>
          </div>
        </div>
      ) : null}

      {results?.length ? (
        <details className="rounded-lg border border-gray-200 text-xs" open={results.some((r) => !r.ok)}>
          <summary className="cursor-pointer px-3 py-2 font-bold">{tx('Last save: row results', 'نتيجة آخر حفظ')}</summary>
          <ul className="max-h-48 overflow-auto px-3 pb-2">{results.map((r) => <li key={`${r.id}${r.row ?? ''}`} className={r.ok ? 'text-green-700' : 'text-red-700'}>{r.ok ? '✓' : '✕'} {r.sku}{r.row ? ` (${tx('row', 'صف')} ${r.row})` : ''} {r.error ?? ''}</li>)}</ul>
        </details>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500"><tr>
            <th className="w-8 px-2 py-2"><input type="checkbox" aria-label={tx('Select page', 'تحديد الصفحة')} checked={allOnPage} onChange={() => setSel((s) => { const n = new Set(s); view.forEach((r) => (allOnPage ? n.delete(r.id) : n.add(r.id))); return n; })} /></th>
            <th className="px-2 py-2 text-start">{tx('Product', 'المنتج')}</th><th className="px-2 py-2 text-end">{tx('homeX price', 'سعر homeX')}</th>
            <th className="px-2 py-2 text-end">{tx('Reference', 'المرجع')}</th><th className="px-2 py-2 text-end">{tx('Saving', 'التوفير')}</th>
            <th className="px-2 py-2 text-start">{tx('Type', 'النوع')}</th><th className="px-2 py-2 text-start">{tx('Status', 'الحالة')}</th><th className="px-2 py-2" />
          </tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">{tx('Loading…', 'جاري التحميل…')}</td></tr> : null}
            {!loading && !view.length ? <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">{tx('No products match.', 'مفيش منتجات مطابقة.')}</td></tr> : null}
            {view.map((r) => {
              const ref = refOf(r);
              const editing = r.colors?.find((c) => c.variant_id === subject);
              return (
                <Fragment key={r.id}>
                  <tr className="border-t border-gray-100">
                    <td className="px-2 py-2"><input type="checkbox" aria-label={`${tx('Select', 'تحديد')} ${r.sku}`} checked={sel.has(r.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} /></td>
                    <td className="px-2 py-2"><span className="block font-bold text-gray-900">{r.brand} {r.model}</span><span className="block text-xs text-gray-500">{r.sku}{r.published ? '' : ` · ${tx('unpublished', 'غير منشور')}`}</span></td>
                    <td className="px-2 py-2 text-end font-bold tabular-nums">{r.colors?.length ? <span className="me-1 text-[11px] font-semibold text-gray-500">{tx('From', 'يبدأ من')}</span> : null}{egp(r.price)}</td>
                    <td className="px-2 py-2 text-end tabular-nums text-gray-600">{egp(ref)}{r.type === 'MARKET' && r.market ? <span className="block text-[11px]">{r.market.retailer} · {r.market.observed_date}</span> : null}</td>
                    <td className="px-2 py-2 text-end tabular-nums">{r.savings ? <>{egp(r.savings)}<span className="block text-[11px] text-gray-500">{r.percent}%</span></> : '—'}</td>
                    <td className="px-2 py-2 text-xs">{typeLabel(r.type)}</td>
                    <td className="px-2 py-2 text-xs">{statusCell(r)}</td>
                    <td className="px-2 py-2 text-end"><button type="button" onClick={() => openEditor(r)} aria-expanded={open === r.id} className="rounded-md border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">{open === r.id ? tx('Close', 'قفل') : tx('Edit', 'تعديل')}</button></td>
                  </tr>
                  {(r.colors ?? []).map((c) => (
                    <tr key={c.variant_id} className={`border-t border-gray-50 text-xs ${open === r.id && subject === c.variant_id ? 'bg-brand-50/50' : ''}`}>
                      <td />
                      <td className="px-2 py-1.5 ps-5 text-gray-700"><span className="font-semibold">↳ {c.color}</span>{c.sku ? <span className="ms-1 text-gray-400">{c.sku}</span> : null}</td>
                      <td className="px-2 py-1.5 text-end font-semibold tabular-nums">{egp(c.price)}</td>
                      <td className="px-2 py-1.5 text-end tabular-nums text-gray-600">{egp(refOf(c))}</td>
                      <td className="px-2 py-1.5 text-end tabular-nums">{c.savings ? <>{egp(c.savings)} <span className="text-gray-500">{c.percent}%</span></> : '—'}</td>
                      <td className="px-2 py-1.5">{typeLabel(c.type)}</td>
                      <td className="px-2 py-1.5">{statusCell(c)}</td>
                      <td className="px-2 py-1.5 text-end"><button type="button" onClick={() => openEditor(r, c.variant_id)} className="rounded-md border border-gray-200 px-2 py-0.5 text-[11px] font-bold text-gray-600 hover:bg-gray-50">{tx('Edit', 'تعديل')}</button></td>
                    </tr>
                  ))}
                  {open === r.id ? (
                    <tr className="bg-gray-50/70"><td colSpan={8} className="px-3 py-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <fieldset className="space-y-2">
                          <legend className="text-xs font-black text-gray-700">{tx('Price and offer', 'السعر والعرض')}</legend>
                          {r.colors?.length ? (
                            <label className="block text-xs font-semibold text-gray-600">{tx('Color', 'اللون')}
                              <select className={input} value={subject ?? ''} onChange={(e) => pickColor(r, e.target.value)}>
                                {r.colors.map((c) => <option key={c.variant_id} value={c.variant_id}>{c.color}{c.sku ? ` · ${c.sku}` : ''}</option>)}
                              </select>
                            </label>
                          ) : null}
                          <label className="block text-xs font-semibold text-gray-600">{editing ? tx(`Selling price of ${editing.color} (EGP)`, `سعر بيع ${editing.color}`) : tx('homeX selling price (EGP)', 'سعر بيع homeX')}<input inputMode="numeric" className={input} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Offer type', 'نوع العرض')}
                            <select className={input} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                              <option value="MARKET">{typeLabel('MARKET')}</option><option value="DISCOUNT">{typeLabel('DISCOUNT')}</option><option value="NONE">{typeLabel('NONE')}</option>
                            </select></label>
                          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700"><input type="checkbox" checked={form.enabled === '1'} disabled={form.type === 'NONE'} onChange={(e) => setForm({ ...form, enabled: e.target.checked ? '1' : '' })} /> {tx('Offer enabled', 'العرض مفعّل')}</label>
                        </fieldset>
                        <fieldset className="space-y-2">
                          <legend className="text-xs font-black text-gray-700">{tx('Market comparison (external retailer)', 'مقارنة سوق (متجر خارجي)')}</legend>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Retailer’s current cash price (EGP) — CLEAR to remove', 'سعر المتجر الحالي — اكتب CLEAR للحذف')}<input className={input} value={form.market_price} onChange={(e) => setForm({ ...form, market_price: e.target.value })} /></label>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Evidence URL (retailer is detected from it)', 'رابط الإثبات')}<input className={input} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Observation date', 'تاريخ المشاهدة')}<input type="date" max={today()} className={input} value={form.observed_date} onChange={(e) => setForm({ ...form, observed_date: e.target.value })} /></label>
                        </fieldset>
                        <fieldset className="space-y-2">
                          <legend className="text-xs font-black text-gray-700">{tx('homeX discount (documented previous homeX price)', 'خصم homeX (سعر homeX سابق موثّق)')}</legend>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Previous homeX price (EGP) — CLEAR to remove', 'سعر homeX السابق — CLEAR للحذف')}<input className={input} value={form.previous_price} onChange={(e) => setForm({ ...form, previous_price: e.target.value })} /></label>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Charged since', 'متطبّق من تاريخ')}<input type="date" max={today()} className={input} value={form.discount_since} onChange={(e) => setForm({ ...form, discount_since: e.target.value })} /></label>
                          <label className="block text-xs font-semibold text-gray-600">{tx('Evidence (price list, invoice period…)', 'الإثبات (قائمة أسعار، فواتير…)')}<input className={input} value={form.discount_evidence} onChange={(e) => setForm({ ...form, discount_evidence: e.target.value })} /></label>
                        </fieldset>
                      </div>
                      {editing ? <p className="mt-2 text-[11px] font-semibold text-gray-600">{tx(`Price and offers here apply to ${editing.color} only. Cards show "From" the cheapest color in stock, with its offer.`, `السعر والعروض هنا للون ${editing.color} بس. الكروت بتعرض "يبدأ من" أرخص لون متاح وعرضه.`)}</p> : null}
                      <p className="mt-2 text-[11px] text-gray-500">{tx('Customers see one offer only when homeX is at least 5% cheaper. A retailer price is never shown as a former homeX price. Stock, photos and publication are not changed here.', 'العميل بيشوف عرض واحد بس لو homeX أرخص 5% على الأقل. سعر المتجر الخارجي عمره ما يتعرض كسعر homeX قديم.')}</p>
                      <button type="button" disabled={busy} onClick={() => void runPreview([editorEdit(r)], 'editor')} className="btn-primary mt-2 disabled:opacity-50">{tx('Review changes', 'مراجعة التغييرات')}</button>
                    </td></tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-600">
        <span>{filtered.length ? `${page * PAGE + 1}–${Math.min(filtered.length, (page + 1) * PAGE)} ${tx('of', 'من')} ${filtered.length}` : '0'}</span>
        <div className="flex gap-1">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded border border-gray-300 px-2 py-1 disabled:opacity-40">{tx('Previous', 'السابق')}</button>
          <span className="px-2 py-1">{page + 1}/{pages}</span>
          <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded border border-gray-300 px-2 py-1 disabled:opacity-40">{tx('Next', 'التالي')}</button>
        </div>
      </div>
    </div>
  );
}
