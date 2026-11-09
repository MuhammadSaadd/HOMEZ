'use client';

/* eslint-disable @next/next/no-img-element */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';

type Ref = { retailer: string; url: string; price: number; observed_at: string; savings_egp: number; savings_pct: number };
type Row = {
  id: string; sku: string; brand: string; model: string; name_en: string; name_ar: string; image: string | null; price: number; status: string; queued: boolean;
  reason: string; reference: Ref | null; last_verified_at: string | null; next_verification_at: string | null; evidence_count: number;
};
type Overview = { published: number; researched: number; verified: number; unresolved: number; expiring: number; expired: number; last_scan: string | null; next_scan: string; source_failures: Record<string, number> };
type Settings = { paused: boolean; auto_approve: boolean; auto_refresh: boolean; last_run?: { at: string; by: string; jobs: number; verified: number; requests: number; log: string[] } };
type Obs = { source: string; url: string; title: string; price: number | null; available: boolean | null; observed_at: string; status: string; reasons: string[]; method: string };

const FILTERS: [string, string, string][] = [
  ['all', 'All', 'الكل'], ['verified', 'Verified', 'مؤكد'], ['no_match', 'No match', 'لا يوجد تطابق'], ['not_cheaper', 'Not cheaper', 'مش أرخص'],
  ['model_mismatch', 'Model mismatch', 'اختلاف الموديل'], ['evidence_blocked', 'Evidence blocked', 'المصدر محجوب'], ['outlier', 'Outlier', 'سعر شاذ'],
  ['expired', 'Expired', 'منتهي'], ['needs_recheck', 'Needs recheck', 'يحتاج مراجعة'], ['in_progress', 'In progress', 'جاري'], ['queued', 'Queued', 'في الانتظار'], ['failed', 'Failed', 'فشل'],
];
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—');

/**
 * Price Intelligence: every published product is researched against current Egyptian retailer listings; verified
 * positive comparisons are published automatically (when enabled) and re-checked before their 14-day expiry.
 * Retailer names are visible here only (owner); customers see "market price" without competitor names.
 */
export default function PriceIntelligencePanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [rows, setRows] = useState<Row[]>([]);
  const [ov, setOv] = useState<Overview | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [jobs, setJobs] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<Obs[]>([]);
  const [ev, setEv] = useState({ url: '', price: '', date: new Date().toISOString().slice(0, 10), note: '', confirm: false });

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ rows: Row[]; overview: Overview; settings: Settings; jobs: Record<string, number> }>('/api/admin/price-intel');
      setRows(r.rows); setOv(r.overview); setSettings(r.settings); setJobs(r.jobs);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}, label = '') {
    setBusy(true); setMsg(null);
    try {
      const r = await adminApiJson<Record<string, unknown>>('/api/admin/price-intel', { method: 'POST', body: JSON.stringify({ action, ...extra }) });
      const parts = ['queued', 'targeted', 'cancelled', 'jobs', 'verified'].filter((k) => k in r).map((k) => `${k}: ${String(r[k])}`);
      setMsg({ ok: true, text: `${label || action} ✓ ${parts.join(' · ')}` });
      await load();
      if (open) await showEvidence(open);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }
  async function showEvidence(id: string) {
    setOpen(id);
    try { const r = await adminApiJson<{ observations: Obs[] }>(`/api/admin/price-intel?product=${id}`); setEvidence(r.observations); } catch { setEvidence([]); }
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (filter === 'all' || r.status === filter || (filter === 'queued' && r.queued)) && (!s || `${r.brand} ${r.model} ${r.sku} ${r.name_en}`.toLowerCase().includes(s)));
  }, [rows, filter, q]);

  function exportCsv() {
    const head = ['sku', 'brand', 'model', 'homex_price', 'status', 'retailer', 'market_price', 'savings_egp', 'savings_pct', 'last_verified', 'next_verification', 'evidence_count', 'reason', 'source_url'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [r.sku, r.brand, r.model, r.price, r.status, r.reference?.retailer, r.reference?.price, r.reference?.savings_egp, r.reference?.savings_pct, r.last_verified_at, r.next_verification_at, r.evidence_count, r.reason, r.reference?.url].map(esc).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `homex-price-intelligence-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  const card = (label: string, value: string | number, tone = 'text-gray-900') => (
    <div className="rounded-lg border border-gray-200 bg-white p-3"><p className="text-[11px] font-semibold uppercase text-gray-500">{label}</p><p className={`mt-1 text-xl font-black ${tone}`}>{value}</p></div>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-600">
        {tx('Every published product is checked against current listings at Egyptian retailers (B.TECH, 2B, Cairo Sales, VGR Official, Mart Egypt, Arzum Egypt, El Alfy, Fiction, Elogail). Exact matches where homeX is cheaper are published as “market price” comparisons, re-checked every 10 days and hidden automatically if they no longer hold or reach 14 days. Noon, Amazon, Jumia and Raya block automated checks — use “Add verified evidence”.',
          'كل منتج منشور بيتقارن بالأسعار الحالية في متاجر مصرية. التطابق التام اللي homeX فيه أرخص بيظهر كـ"سعر السوق"، وبيتراجع كل 10 أيام وبيختفي لوحده لو بطل صحيح أو عدّى 14 يوم. نون وأمازون وجوميا وراية بيمنعوا الفحص الآلي — استخدم "إضافة دليل موثّق".')}
      </p>
      {ov ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {card(tx('Published', 'منشور'), ov.published)}
          {card(tx('Researched', 'تم بحثه'), ov.researched)}
          {card(tx('Verified live', 'مؤكد وظاهر'), ov.verified, 'text-green-700')}
          {card(tx('Unresolved', 'بدون مرجع'), ov.unresolved, 'text-amber-700')}
          {card(tx('Expiring (≥10 days)', 'قرب الانتهاء'), ov.expiring)}
          {card(tx('Expired', 'منتهي'), ov.expired)}
          {card(tx('Jobs queued / running', 'مهام منتظرة / جارية'), `${jobs.queued ?? 0} / ${jobs.running ?? 0}`)}
          {card(tx('Failed jobs', 'مهام فشلت'), jobs.failed ?? 0, (jobs.failed ?? 0) ? 'text-red-600' : 'text-gray-900')}
          <div className="col-span-2 rounded-lg border border-gray-200 bg-white p-3 text-xs text-gray-600 lg:col-span-4">
            <p><b>{tx('Last scan', 'آخر فحص')}:</b> {ov.last_scan ? new Date(ov.last_scan).toLocaleString('en-GB') : '—'}{settings?.last_run ? ` · ${settings.last_run.jobs} jobs, ${settings.last_run.verified} verified, ${settings.last_run.requests} requests` : ''}</p>
            <p><b>{tx('Next scan', 'الفحص الجاي')}:</b> {ov.next_scan}</p>
            <p><b>{tx('Source failures (last run)', 'أخطاء المصادر')}:</b> {Object.entries(ov.source_failures).map(([h, n]) => `${h} ${n}`).join(', ') || '0'}</p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('research_all', {}, tx('Research all', 'بحث الكل'))}>{tx('Research all products', 'بحث كل المنتجات')}</button>
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('research_missing', {}, tx('Research missing', 'بحث الناقص'))}>{tx('Research missing', 'بحث المنتجات الناقصة')}</button>
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('refresh_expiring', {}, tx('Refresh expiring', 'تحديث القريب من الانتهاء'))}>{tx('Refresh expiring', 'تحديث القريب من الانتهاء')}</button>
        <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('run_now', {}, tx('Run now', 'تشغيل الآن'))}>{busy ? tx('Working… (up to 4 min)', 'جاري… (لحد 4 دقايق)') : tx('Run now', 'تشغيل الآن')}</button>
        {settings?.paused
          ? <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('resume')}>{tx('Resume research', 'استئناف البحث')}</button>
          : <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={busy} onClick={() => void act('pause')}>{tx('Pause research', 'إيقاف البحث مؤقتًا')}</button>}
        <button type="button" className="px-3 py-1.5 text-sm text-red-600" disabled={busy} onClick={() => void act('cancel_pending')}>{tx('Cancel pending', 'إلغاء المنتظر')}</button>
        <button type="button" className="px-3 py-1.5 text-sm underline" onClick={exportCsv}>{tx('Export results', 'تصدير النتائج')}</button>
      </div>
      {settings ? (
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={settings.auto_approve} disabled={busy} onChange={(e) => void act('set_auto_approve', { value: e.target.checked })} />{tx('Automatic approval of verified comparisons', 'اعتماد تلقائي للمقارنات المؤكدة')}</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={settings.auto_refresh} disabled={busy} onChange={(e) => void act('set_auto_refresh', { value: e.target.checked })} />{tx('Automatic refresh and retries', 'تحديث وإعادة محاولة تلقائية')}</label>
          {settings.paused ? <span className="font-bold text-amber-700">{tx('Research paused', 'البحث متوقف مؤقتًا')}</span> : null}
        </div>
      ) : null}
      {msg ? <p className={`text-sm font-semibold ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.text}</p> : null}

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map(([k, en, a]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded border px-2 py-1 text-xs ${filter === k ? 'border-gray-800 font-bold' : 'border-gray-200'}`}>
            {tx(en, a)} ({k === 'all' ? rows.length : k === 'queued' ? rows.filter((r) => r.queued).length : rows.filter((r) => r.status === k).length})
          </button>
        ))}
        <input className="input-field ms-auto w-56 py-1 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search SKU / model', 'بحث بالموديل')} />
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-gray-50 text-gray-600">
            <tr>{[tx('Product', 'المنتج'), 'homeX', tx('Market ref.', 'مرجع السوق'), tx('Save', 'التوفير'), '%', tx('Status', 'الحالة'), tx('Verified', 'اتأكد'), tx('Next', 'التالي'), tx('Evidence', 'أدلة'), ''].map((h) => <th key={h} className="px-2 py-2 text-start">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-t border-gray-100 align-top">
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      {r.image ? <img src={r.image} alt="" className="h-8 w-8 rounded object-contain" /> : <span className="h-8 w-8 rounded bg-gray-100" />}
                      <div><p className="font-semibold">{ar && r.name_ar ? r.name_ar : r.name_en}</p><p className="text-gray-500">{r.sku} · {r.model}</p></div>
                    </div>
                  </td>
                  <td className="px-2">{r.price.toLocaleString()}</td>
                  <td className="px-2">{r.reference ? <><span className="font-semibold">{r.reference.price.toLocaleString()}</span><span className="block text-gray-500">{r.reference.retailer}</span></> : '—'}</td>
                  <td className="px-2 font-semibold text-green-700">{r.reference ? r.reference.savings_egp.toLocaleString() : '—'}</td>
                  <td className="px-2">{r.reference ? `${r.reference.savings_pct}%` : '—'}</td>
                  <td className="px-2"><span className="font-semibold">{r.status}{r.queued ? ' · queued' : ''}</span>{r.reason ? <span className="block max-w-[220px] text-gray-500">{r.reason}</span> : null}</td>
                  <td className="px-2">{fmt(r.last_verified_at)}</td>
                  <td className="px-2">{fmt(r.next_verification_at)}</td>
                  <td className="px-2">{r.evidence_count}</td>
                  <td className="whitespace-nowrap px-2">
                    <button type="button" className="text-blue-700 underline" disabled={busy} onClick={() => void act('research_product', { id: r.id }, r.sku)}>{tx('Research', 'ابحث')}</button>{' '}
                    <button type="button" className="text-blue-700 underline" onClick={() => (open === r.id ? setOpen(null) : void showEvidence(r.id))}>{tx('Evidence', 'الأدلة')}</button>
                  </td>
                </tr>
                {open === r.id ? (
                  <tr className="bg-gray-50">
                    <td colSpan={10} className="space-y-2 px-3 py-2">
                      {evidence.length ? (
                        <ul className="space-y-1">
                          {evidence.map((o, i) => (
                            <li key={i} className={o.status === 'verified' ? 'text-gray-800' : 'text-gray-500'}>
                              <b>{o.source}</b> {o.price != null ? `${Number(o.price).toLocaleString()} EGP` : ''} · {o.available ? tx('in stock', 'متوفر') : tx('not available', 'غير متوفر')} · {fmt(o.observed_at)} · {o.status}{o.reasons?.length ? ` (${o.reasons.join('; ')})` : ''} · <a href={o.url} target="_blank" rel="noopener noreferrer" className="underline">{tx('open', 'فتح')}</a>
                              <span className="block text-[11px]">{o.title}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-gray-500">{tx('No evidence stored yet.', 'لا توجد أدلة بعد.')}</p>}
                      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-2">
                        <b>{tx('Add verified evidence', 'إضافة دليل موثّق')}:</b>
                        <input className="input-field w-72 py-1" placeholder={tx('Retailer product URL (https)', 'رابط المنتج عند المتجر')} value={ev.url} onChange={(e) => setEv({ ...ev, url: e.target.value })} />
                        <input className="input-field w-28 py-1" inputMode="numeric" placeholder={tx('Cash price', 'سعر الكاش')} value={ev.price} onChange={(e) => setEv({ ...ev, price: e.target.value })} />
                        <input type="date" className="input-field py-1" max={new Date().toISOString().slice(0, 10)} value={ev.date} onChange={(e) => setEv({ ...ev, date: e.target.value })} />
                        <input className="input-field w-48 py-1" placeholder={tx('Note (optional)', 'ملاحظة')} value={ev.note} onChange={(e) => setEv({ ...ev, note: e.target.value })} />
                        <label className="flex items-center gap-1"><input type="checkbox" checked={ev.confirm} onChange={(e) => setEv({ ...ev, confirm: e.target.checked })} />{tx('Exact model/variant, new, in stock, current cash price', 'نفس الموديل واللون، جديد، متوفر، سعر كاش حالي')}</label>
                        <button type="button" className="btn-primary px-3 py-1 text-xs" disabled={busy || !ev.confirm || !ev.url || !ev.price}
                          onClick={() => void act('add_evidence', { id: r.id, url: ev.url, price: ev.price, observed_date: ev.date, note: ev.note, confirm: ev.confirm }, tx('Evidence added', 'تمت الإضافة')).then(() => setEv({ ...ev, url: '', price: '', note: '', confirm: false }))}>
                          {tx('Save & queue', 'حفظ وإضافة للطابور')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {settings?.last_run?.log?.length ? (
        <details className="text-xs text-gray-600"><summary className="cursor-pointer font-semibold">{tx('Last run log', 'سجل آخر تشغيل')}</summary><pre className="mt-1 whitespace-pre-wrap">{settings.last_run.log.join('\n')}</pre></details>
      ) : null}
    </div>
  );
}
