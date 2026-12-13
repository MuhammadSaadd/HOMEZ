'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { adminFetch, adminApiJson } from '@/lib/adminApiClient';
import { buildTemplateCsv, CSV_MAX_BYTES, type PlannedRow } from '@/lib/catalogImport';

type Preview = {
  filename: string;
  headerErrors: string[];
  ignoredColumns: string[];
  summary: { total: number; create: number; update: number; unchanged: number; error: number; stockChanges: number };
  rows: PlannedRow[];
  fingerprint: string | null;
};

interface Props {
  ar: boolean;
  selectedIds: string[];
  /** IDs of every product matching the current Products filters. */
  collectFilteredIds: () => Promise<string[]>;
  onImported: () => void;
}

function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const KIND_STYLE: Record<PlannedRow['kind'], string> = {
  create: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  update: 'bg-sky-50 text-sky-800 border-sky-200',
  unchanged: 'bg-gray-50 text-gray-600 border-gray-200',
  error: 'bg-red-50 text-red-800 border-red-200',
};

export default function CatalogCsvPanel({ ar, selectedIds, collectFilteredIds, onImported }: Props) {
  const tx = (en: string, arText: string) => (ar ? arText : en);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [csv, setCsv] = useState<{ text: string; name: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [filter, setFilter] = useState<'changes' | 'all' | 'error'>('changes');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/admin-session', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((j: { role?: string }) => setRole(j.role ?? null))
      .catch(() => setRole(null));
  }, []);

  if (role !== 'owner') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-gray-600">
        {role === null ? tx('Checking access…', 'جارٍ التحقق من الصلاحيات…') : tx('Only the owner can import or export the catalogue.', 'الاستيراد والتصدير متاحان للمالك فقط.')}
      </div>
    );
  }

  async function exportIds(kind: 'all' | 'selected' | 'filtered') {
    setError('');
    setNotice('');
    setBusy(`export-${kind}`);
    try {
      let ids: string[] | undefined;
      if (kind === 'selected') {
        if (!selectedIds.length) throw new Error(tx('Select products in the list first.', 'اختر منتجات من القائمة أولاً.'));
        ids = selectedIds;
      } else if (kind === 'filtered') {
        ids = await collectFilteredIds();
        if (!ids.length) throw new Error(tx('No products match the current filters.', 'لا توجد منتجات مطابقة للفلاتر الحالية.'));
      }
      const res = await adminFetch('/api/admin/catalog-io/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids ? { ids } : {}),
      });
      if (!res.ok) throw new Error(tx('Export failed.', 'فشل التصدير.'));
      const count = res.headers.get('X-Row-Count') ?? '';
      saveBlob(`homex-products-${kind}-${new Date().toISOString().slice(0, 10)}.csv`, await res.blob());
      setNotice(tx(`Exported ${count} products.`, `تم تصدير ${count} منتج.`));
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Export failed.', 'فشل التصدير.'));
    } finally {
      setBusy(null);
    }
  }

  async function onFile(file: File | undefined) {
    setError('');
    setNotice('');
    setPreview(null);
    setConfirmed(false);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      setError(tx('Choose a .csv file (Excel: Save As → CSV UTF-8).', 'اختر ملف ‎.csv (من إكسل: حفظ باسم ← CSV UTF-8).'));
      return;
    }
    if (file.size > CSV_MAX_BYTES) {
      setError(tx('The file is larger than 2 MB.', 'حجم الملف أكبر من 2 ميجابايت.'));
      return;
    }
    const text = await file.text();
    setCsv({ text, name: file.name });
    setBusy('preview');
    try {
      const res = await adminApiJson<Preview & { ok: boolean; error?: string }>('/api/admin/catalog-io/preview', {
        method: 'POST',
        body: JSON.stringify({ csv: text, filename: file.name }),
      });
      setPreview(res);
      setFilter(res.summary.error ? 'error' : 'changes');
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Could not check the file.', 'تعذر فحص الملف.'));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function apply() {
    if (!csv || !preview?.fingerprint || !confirmed) return;
    setBusy('apply');
    setError('');
    try {
      const res = await adminApiJson<{ ok: boolean; result?: { inserted: number; updated: number; colors?: number; stock_changes: number } }>(
        '/api/admin/catalog-io/apply',
        { method: 'POST', body: JSON.stringify({ csv: csv.text, filename: csv.name, fingerprint: preview.fingerprint, confirm: true }) },
      );
      const r = res.result ?? { inserted: 0, updated: 0, stock_changes: 0 };
      setNotice(tx(
        `Import complete: ${r.inserted} added (as drafts), ${r.updated} updated, ${r.colors ?? 0} colors saved, ${r.stock_changes} stock changes recorded.`,
        `اكتمل الاستيراد: ${r.inserted} مضاف (كمسودة)، ${r.updated} محدَّث، ${r.colors ?? 0} لون محفوظ، ${r.stock_changes} تعديل مخزون مسجل.`,
      ));
      setPreview(null);
      setCsv(null);
      setConfirmed(false);
      onImported();
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('Import failed; nothing was changed.', 'فشل الاستيراد ولم يتم تغيير أي شيء.'));
    } finally {
      setBusy(null);
    }
  }

  const shownRows = preview
    ? preview.rows.filter((r) => (filter === 'all' ? true : filter === 'error' ? r.kind === 'error' : r.kind !== 'unchanged'))
    : [];

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Download size={16} aria-hidden /> {tx('Export products', 'تصدير المنتجات')}
        </h3>
        <p className="mt-1 text-sm text-gray-600">
          {tx('UTF-8 CSV that opens in Excel. Edit it and import it back to update products.', 'ملف CSV بترميز UTF-8 يفتح في إكسل. عدّله ثم استورده لتحديث المنتجات.')}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={!!busy} onClick={() => exportIds('all')}>
            {busy === 'export-all' ? tx('Exporting…', 'جارٍ التصدير…') : tx('Export all', 'تصدير الكل')}
          </button>
          <button type="button" className="btn-outline" disabled={!!busy} onClick={() => exportIds('filtered')}>
            {busy === 'export-filtered' ? tx('Exporting…', 'جارٍ التصدير…') : tx('Export current filters', 'تصدير نتائج الفلاتر')}
          </button>
          <button type="button" className="btn-outline" disabled={!!busy || !selectedIds.length} onClick={() => exportIds('selected')}>
            {tx(`Export selected (${selectedIds.length})`, `تصدير المحدد (${selectedIds.length})`)}
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => saveBlob('homex-products-template.csv', new Blob([buildTemplateCsv()], { type: 'text/csv;charset=utf-8' }))}
          >
            <FileSpreadsheet size={15} aria-hidden /> {tx('Download template', 'تحميل القالب')}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Upload size={16} aria-hidden /> {tx('Import products', 'استيراد المنتجات')}
        </h3>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-gray-600">
          <li>{tx('Rows match by product ID, then by exact SKU. Names are never used to match.', 'تتم المطابقة بمعرف المنتج ثم برمز SKU المطابق تمامًا، ولا تتم المطابقة بالاسم أبدًا.')}</li>
          <li>{tx('New products are added as drafts. Stock changes are recorded in the inventory history.', 'المنتجات الجديدة تضاف كمسودة، وتعديلات المخزون تسجل في سجل المخزون.')}</li>
          <li>{tx('Only columns in your file are changed. Empty price or stock cells leave the value unchanged.', 'تتغير فقط الأعمدة الموجودة في ملفك. خانة السعر أو المخزون الفارغة لا تغير القيمة.')}</li>
          <li>{tx('Compare-at price must be higher than the selling price; leave it empty for no discount.', 'السعر قبل الخصم يجب أن يكون أعلى من سعر البيع؛ اتركه فارغًا إذا لا يوجد خصم.')}</li>
          <li>{tx(
            'Colors: put each color on its own row under the product, with parent_sku (the product SKU), color, color_ar and optionally its own sku, price_egp, stock and image_urls. A product with colors takes its stock (total) and price (cheapest) from them. Removing a color is done in the product editor.',
            'الألوان: كل لون في صف مستقل تحت المنتج، فيه parent_sku (رمز المنتج) و color و color_ar واختياريًا sku خاص به و price_egp و stock و image_urls. المنتج اللي له ألوان مخزونه مجموع الألوان وسعره أرخص لون. حذف لون يتم من محرر المنتج.',
          )}</li>
        </ul>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-gray-700 hover:border-slate-400">
          <Upload size={15} aria-hidden />
          {busy === 'preview' ? tx('Checking file…', 'جارٍ فحص الملف…') : tx('Choose CSV file (max 2 MB)', 'اختر ملف CSV (حتى 2 ميجابايت)')}
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" disabled={!!busy} onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      </section>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>
      ) : null}
      {notice ? (
        <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={15} aria-hidden /> {notice}
        </p>
      ) : null}

      {preview ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5" aria-label={tx('Import preview', 'معاينة الاستيراد')}>
          <h3 className="text-base font-bold text-gray-900">{tx('Preview', 'المعاينة')}: <span className="font-mono text-sm">{preview.filename}</span></h3>
          {preview.headerErrors.length ? (
            <ul className="mt-2 space-y-1 text-sm font-semibold text-red-800">
              {preview.headerErrors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-5">
                {([
                  ['create', tx('New (draft)', 'جديد (مسودة)'), preview.summary.create],
                  ['update', tx('Updates', 'تحديثات'), preview.summary.update],
                  ['unchanged', tx('Unchanged', 'بدون تغيير'), preview.summary.unchanged],
                  ['error', tx('Errors', 'أخطاء'), preview.summary.error],
                ] as const).map(([k, label, n]) => (
                  <div key={k} className={`rounded-lg border px-2 py-2 ${KIND_STYLE[k]}`}>
                    <p className="text-lg font-extrabold">{n}</p>
                    <p className="text-xs font-semibold">{label}</p>
                  </div>
                ))}
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-amber-900">
                  <p className="text-lg font-extrabold">{preview.summary.stockChanges}</p>
                  <p className="text-xs font-semibold">{tx('Stock changes', 'تعديلات مخزون')}</p>
                </div>
              </div>
              {preview.ignoredColumns.length ? (
                <p className="mt-2 text-xs text-gray-600">{tx('Ignored columns', 'أعمدة متجاهلة')}: {preview.ignoredColumns.join(', ')}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {(['changes', 'error', 'all'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setFilter(f)}
                    className={`rounded-full border px-3 py-1 font-semibold ${filter === f ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-gray-700'}`}>
                    {f === 'changes' ? tx('Changes', 'التغييرات') : f === 'error' ? tx('Errors', 'الأخطاء') : tx('All rows', 'كل الصفوف')}
                  </button>
                ))}
              </div>
              <div className="mt-3 max-h-[28rem] overflow-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[640px] text-start text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-gray-700">
                    <tr>
                      <th className="px-2 py-2 text-start">{tx('Row', 'صف')}</th>
                      <th className="px-2 py-2 text-start">{tx('Result', 'النتيجة')}</th>
                      <th className="px-2 py-2 text-start">SKU</th>
                      <th className="px-2 py-2 text-start">{tx('Product', 'المنتج')}</th>
                      <th className="px-2 py-2 text-start">{tx('Details', 'التفاصيل')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.slice(0, 500).map((r) => (
                      <tr key={r.line} className="border-t border-slate-100 align-top">
                        <td className="px-2 py-2 font-mono">{r.line}</td>
                        <td className="px-2 py-2"><span className={`rounded border px-1.5 py-0.5 font-semibold ${KIND_STYLE[r.kind]}`}>{r.kind}</span></td>
                        <td className="px-2 py-2 font-mono" dir="ltr">{r.sku}</td>
                        <td className="max-w-[14rem] px-2 py-2">{r.name}</td>
                        <td className="px-2 py-2">
                          {r.errors.map((e) => <p key={e} className="font-semibold text-red-700">{e}</p>)}
                          {r.warnings.map((w) => (
                            <p key={w} className="flex items-start gap-1 text-amber-800"><AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden />{w}</p>
                          ))}
                          {r.changes.slice(0, 12).map((c) => (
                            <p key={c.field} className="break-words text-gray-700">
                              <span className="font-semibold">{c.field}</span>: <span className="text-gray-500 line-through">{c.from.slice(0, 80) || '∅'}</span> → {c.to.slice(0, 80) || '∅'}
                            </p>
                          ))}
                        </td>
                      </tr>
                    ))}
                    {!shownRows.length ? (
                      <tr><td colSpan={5} className="px-2 py-6 text-center text-gray-500">{tx('Nothing to show.', 'لا يوجد ما يعرض.')}</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {preview.summary.error ? (
                <p className="mt-3 text-sm font-semibold text-red-800">
                  {tx('Fix the errors in your file and upload it again. Nothing has been changed.', 'صحح الأخطاء في الملف ثم ارفعه مرة أخرى. لم يتم تغيير أي شيء.')}
                </p>
              ) : preview.summary.create + preview.summary.update === 0 ? (
                <p className="mt-3 text-sm font-semibold text-gray-700">{tx('No changes to import.', 'لا توجد تغييرات للاستيراد.')}</p>
              ) : (
                <div className="mt-4 space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <label className="flex items-start gap-2 text-sm font-semibold text-amber-900">
                    <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                    {tx(
                      `I reviewed this preview. Apply ${preview.summary.create} new and ${preview.summary.update} updated products.`,
                      `راجعت المعاينة. طبّق ${preview.summary.create} منتج جديد و${preview.summary.update} تحديث.`,
                    )}
                  </label>
                  <button type="button" className="btn-primary" disabled={!confirmed || !!busy} onClick={apply}>
                    {busy === 'apply' ? tx('Importing…', 'جارٍ الاستيراد…') : tx('Import now', 'استيراد الآن')}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
