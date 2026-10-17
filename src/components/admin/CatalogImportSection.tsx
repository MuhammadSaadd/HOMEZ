'use client';

import { useCallback, useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { adminFetch } from '@/lib/adminApiClient';
import { normalizeDedupeName, parseBoolLoose, parseCsvText, parseNumberLoose } from '@/lib/catalogCsv';
import { normalizeProduct } from '@/lib/storefront';
import { formatPrice } from '@/lib/format';
import type { Product } from '@/types';

type Row = Record<string, unknown>;
type CatalogImportMode = 'ready' | 'needs_review';

function slugifyCategory(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface PreviewRow {
  index: number;
  record: Record<string, string>;
  valid: boolean;
  skipReason?: string;
  duplicateWith?: 'existing' | 'file';
}

function normalizeBrandModelKey(brand: string, model: string) {
  const b = brand.trim().toLowerCase().replace(/\s+/g, ' ');
  const m = model.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${b}|${m}`;
}

function buildDuplicateIndex(products: Product[]) {
  const byName = new Set<string>();
  const byBrandModel = new Set<string>();
  products.forEach((p) => {
    const nm = normalizeDedupeName(p.name_en || p.name || '');
    if (nm) byName.add(nm);
    const brand = (p.brand && p.brand !== 'IM ZONE' ? p.brand : '').trim();
    const model = ((p as Product & { model?: string }).model || '').trim();
    if (brand && model) {
      byBrandModel.add(normalizeBrandModelKey(brand, model));
    }
  });
  return { byName, byBrandModel };
}

async function insertProductRowFlexible(payloadFull: Record<string, unknown>): Promise<{ data?: Row; error?: string }> {
  const legacy: Record<string, unknown> = {
    name: payloadFull.name,
    brand: payloadFull.brand,
    model: payloadFull.model,
    price: payloadFull.price,
    market_price: payloadFull.market_price,
    category: payloadFull.category,
    subcategory: payloadFull.subcategory,
    category_slug: payloadFull.category_slug,
    stock: payloadFull.stock,
    image: payloadFull.image,
    description: payloadFull.description,
    competitor_name: payloadFull.competitor_name ?? payloadFull.reference_source,
    competitor_url: payloadFull.competitor_url ?? payloadFull.reference_url,
    is_active: payloadFull.is_active,
    is_featured: payloadFull.is_featured,
    is_cheapest: payloadFull.is_cheapest,
    is_offer: payloadFull.is_offer,
    is_on_sale: payloadFull.is_on_sale,
    needs_review: payloadFull.needs_review,
    reference_source: payloadFull.reference_source,
    reference_url: payloadFull.reference_url,
    image_source_url: payloadFull.image_source_url,
    price_strategy: payloadFull.price_strategy,
    pricing_warning: payloadFull.pricing_warning,
    image_status: payloadFull.image_status,
    image_quality: payloadFull.image_quality,
  };

  const minimal = {
    name: payloadFull.name,
    price: payloadFull.price,
    stock: payloadFull.stock,
    category: payloadFull.category,
    image: payloadFull.image,
    description: payloadFull.description,
    is_active: false,
    brand: payloadFull.brand,
    market_price: payloadFull.market_price,
    competitor_name: payloadFull.competitor_name ?? payloadFull.reference_source,
    competitor_url: payloadFull.competitor_url ?? payloadFull.reference_url,
  };

  const attempts = [payloadFull, legacy, minimal];
  for (const body of attempts) {
    const res = await adminFetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const j = (await res.json().catch(() => ({}))) as { product?: Row; error?: string; code?: string };
    if (res.ok && j.product) return { data: j.product as Row };
    if (j.code !== '42703') return { error: j.error ?? 'Insert failed' };
  }

  return { error: 'Insert failed' };
}

interface CatalogImportSectionProps {
  language: 'en' | 'ar';
  products: Product[];
  assertAdminWriteAccess: (table: string, operation: 'insert' | 'update' | 'delete' | 'upload') => Promise<void>;
  onProductsAdded: (rows: Product[]) => void;
  showMessage: (msg: string) => void;
}

export default function CatalogImportSection({
  language,
  products,
  assertAdminWriteAccess,
  onProductsAdded,
  showMessage,
}: CatalogImportSectionProps) {
  const [fileName, setFileName] = useState('');
  const [importMode, setImportMode] = useState<CatalogImportMode>('ready');
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [importLogs, setImportLogs] = useState<{ ok: number; failed: number; failures: { name: string; message: string }[] }>({ ok: 0, failed: 0, failures: [] });
  const [busy, setBusy] = useState(false);

  const dupIndex = useMemo(() => buildDuplicateIndex(products), [products]);

  const analyze = useCallback(
    (records: Record<string, string>[], mode: CatalogImportMode) => {
      const seenNamesFile = new Set<string>();
      const seenBmFile = new Set<string>();

      return records.map((record, idx) => {
        const rowIndex = idx + 1;
        const name = (record.name || '').trim();
        const priceNum = parseNumberLoose(record.price, NaN);
        const needsReviewCsv = parseBoolLoose(record.needs_review);

        if (!name) {
          return {
            index: rowIndex,
            record,
            valid: false as const,
            skipReason: language === 'ar' ? 'اسم فارغ' : 'Missing name',
          };
        }
        if (!Number.isFinite(priceNum) || priceNum < 0) {
          return {
            index: rowIndex,
            record,
            valid: false as const,
            skipReason: language === 'ar' ? 'سعر غير صالح' : 'Invalid price',
          };
        }

        if (mode === 'ready' && needsReviewCsv) {
          return {
            index: rowIndex,
            record,
            valid: false as const,
            skipReason: language === 'ar' ? 'ليست ضمن Ready' : 'Not a ready row',
          };
        }
        if (mode === 'needs_review' && !needsReviewCsv) {
          return {
            index: rowIndex,
            record,
            valid: false as const,
            skipReason: language === 'ar' ? 'ليست ضمن Needs review' : 'Not a needs-review row',
          };
        }

        const nKey = normalizeDedupeName(name);
        const brand = (record.brand || '').trim();
        const model = (record.model || '').trim();
        const bmKey = brand && model ? normalizeBrandModelKey(brand, model) : '';

        let duplicateWith: 'existing' | 'file' | undefined;

        if (dupIndex.byName.has(nKey)) duplicateWith = 'existing';
        else if (bmKey && dupIndex.byBrandModel.has(bmKey)) duplicateWith = 'existing';
        else if (seenNamesFile.has(nKey)) duplicateWith = 'file';
        else if (bmKey && seenBmFile.has(bmKey)) duplicateWith = 'file';

        if (duplicateWith) {
          return {
            index: rowIndex,
            record,
            valid: false as const,
            skipReason:
              duplicateWith === 'existing'
                ? (language === 'ar' ? 'مكرر في الكتالوج' : 'Duplicate in catalog')
                : (language === 'ar' ? 'تكرار داخل الملف' : 'Duplicate in file'),
            duplicateWith,
          };
        }

        seenNamesFile.add(nKey);
        if (bmKey) seenBmFile.add(bmKey);
        return { index: rowIndex, record, valid: true as const };
      });
    },
    [dupIndex, language],
  );

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportProgress(null);
    const text = await file.text();
    const { rows } = parseCsvText(text);
    setRawRows(rows);
    setPreviewRows(analyze(rows, importMode));
    setImportLogs({ ok: 0, failed: 0, failures: [] });
  }

  const stats = useMemo(() => {
    const validRows = previewRows.filter((row) => row.valid).length;
    const dupExisting = previewRows.filter((row) => row.duplicateWith === 'existing').length;
    const dupFile = previewRows.filter((row) => row.duplicateWith === 'file').length;

    let missingPrices = 0;
    let missingImages = 0;
    const catSet = new Set<string>();
    const subcatSet = new Set<string>();

    rawRows.forEach((record) => {
      const priceNum = parseNumberLoose(record.price, NaN);
      if (!Number.isFinite(priceNum) || priceNum <= 0) missingPrices += 1;
      if (!(record.image || '').trim()) missingImages += 1;
      if ((record.category || '').trim()) catSet.add(record.category.trim());
      if ((record.subcategory || '').trim()) subcatSet.add(record.subcategory.trim());
    });

    return {
      totalRows: rawRows.length,
      validRows,
      duplicateTotal: dupExisting + dupFile,
      dupExisting,
      dupFile,
      missingPrices,
      missingImages,
      categories: Array.from(catSet).sort(),
      subcategories: Array.from(subcatSet).sort(),
    };
  }, [previewRows, rawRows]);

  function remapImportMode(next: CatalogImportMode) {
    setImportMode(next);
    if (rawRows.length) setPreviewRows(analyze(rawRows, next));
  }

  function rowToInsertPayload(record: Record<string, string>): Record<string, unknown> {
    const name = record.name.trim();
    const category = record.category.trim() || '';
    const subcategory = record.subcategory.trim() || '';
    const brand = record.brand.trim() || '';
    const model = record.model.trim() || '';
    const price = parseNumberLoose(record.price, 0);
    const stock = parseNumberLoose(record.stock, 10) || 10;
    const marketPriceRaw = parseNumberLoose(record.market_price, NaN);
    const marketPriceOut = Number.isFinite(marketPriceRaw) && marketPriceRaw >= 0 ? marketPriceRaw : null;
    const isCheapest = !!(marketPriceOut !== null && marketPriceOut > 0 && price < marketPriceOut);

    const isFeatured = parseBoolLoose(record.is_featured);
    const isOffer = parseBoolLoose(record.is_offer);
    let needsReviewFinal = parseBoolLoose(record.needs_review);
    if (importMode === 'ready') needsReviewFinal = false;
    if (importMode === 'needs_review') needsReviewFinal = true;

    const pricingWarning = parseBoolLoose(record.pricing_warning);
    const image = (record.image || '').trim() || null;

    return {
      name,
      brand: brand || null,
      model: model || null,
      category,
      subcategory: subcategory || null,
      category_slug: slugifyCategory(category || 'general'),
      price,
      stock,
      image,
      description: record.description.trim() || null,
      market_price: marketPriceOut,
      price_strategy: record.price_strategy?.trim() || null,
      pricing_warning: pricingWarning,
      image_status: record.image_status?.trim() || null,
      image_quality: record.image_quality?.trim() || null,
      needs_review: needsReviewFinal,
      reference_source: record.reference_source?.trim() || null,
      reference_url: record.reference_url?.trim() || null,
      image_source_url: record.image_source_url?.trim() || null,
      is_active: false,
      is_featured: isFeatured,
      is_offer: isOffer,
      is_cheapest: isCheapest,
      competitor_name: record.reference_source?.trim() || null,
      competitor_url: record.reference_url?.trim() || null,
      is_on_sale: isOffer,
    };
  }

  async function runImport() {
    const targets = previewRows.filter((row) => row.valid);
    if (!targets.length) {
      showMessage(language === 'ar' ? 'لا صفوف صالحة للاستيراد.' : 'No valid rows to import.');
      return;
    }

    setBusy(true);
    const failList: { name: string; message: string }[] = [];
    const addedProducts: Product[] = [];
    setImportLogs({ ok: 0, failed: 0, failures: [] });
    setImportProgress({ done: 0, total: targets.length });

    try {
      await assertAdminWriteAccess('products', 'insert');

      const BATCH = 50;
      let doneCount = 0;
      for (let b = 0; b < targets.length; b += BATCH) {
        const chunk = targets.slice(b, b + BATCH);
        for (let j = 0; j < chunk.length; j += 1) {
          doneCount += 1;
          const preview = chunk[j];
          const payload = rowToInsertPayload(preview.record);
          try {
            const res = await insertProductRowFlexible(payload);
            setImportProgress({ done: doneCount, total: targets.length });
            if (res.error || !res.data) {
              failList.push({ name: preview.record.name, message: res.error ?? 'Failed' });
              continue;
            }
            addedProducts.push(normalizeProduct(res.data));
          } catch (err) {
            failList.push({ name: preview.record.name, message: err instanceof Error ? err.message : 'Error' });
          }
        }
      }

      setImportLogs({
        ok: addedProducts.length,
        failed: failList.length,
        failures: failList.slice(0, 120),
      });

      if (addedProducts.length) {
        onProductsAdded(addedProducts);
      }

      if (failList.length && !addedProducts.length) {
        showMessage(
          language === 'ar'
            ? `فشل الاستيراد لجميع الصفوف (${failList.length}). راجع رسالة الخطأ أدناه.`
            : `All ${failList.length} row(s) failed. Check errors below.`,
        );
      } else if (addedProducts.length && failList.length) {
        showMessage(
          language === 'ar'
            ? `تم ${addedProducts.length} بنجاح، فشل ${failList.length}.`
            : `Imported ${addedProducts.length}; ${failList.length} failed.`,
        );
      } else if (addedProducts.length) {
        showMessage(language === 'ar' ? `تم استيراد ${addedProducts.length} منتج.` : `Imported ${addedProducts.length} product(s).`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <p className="text-sm font-black text-gray-950">{language === 'ar' ? 'استيراد كتالوج (CSV)' : 'Catalog import (CSV)'}</p>
            <p className="mt-1 text-xs font-semibold text-gray-600">
              {language === 'ar'
                ? 'معاينة إلزامية قبل الإدراج؛ المنتجات تُفعّل لاحقاً من المنتجات.'
                : 'Preview required before insert; activate products later from Products.'}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-slate-50 px-4 py-2 text-xs font-bold text-gray-800 transition hover:bg-white">
            <Upload size={16} />
            {language === 'ar' ? 'اختر ملف CSV' : 'Choose CSV'}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void handleFileChange(e)} />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-gray-500">{language === 'ar' ? 'نوع الدفعة' : 'Batch type'}</span>
          <div className="flex gap-2">
            <button
              type="button"
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${importMode === 'ready' ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600'}`}
              onClick={() => remapImportMode('ready')}
            >
              {language === 'ar' ? 'جاهز (Ready)' : 'Ready only'}
            </button>
            <button
              type="button"
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${importMode === 'needs_review' ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600'}`}
              onClick={() => remapImportMode('needs_review')}
            >
              {language === 'ar' ? 'يحتاج مراجعة' : 'Needs review'}
            </button>
          </div>
          {!!fileName && (
            <span className="text-xs font-semibold text-gray-500 truncate max-w-[200px]" title={fileName}>
              {fileName}
            </span>
          )}
        </div>

        {rawRows.length > 0 && (
          <div className="mt-4 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] font-semibold text-gray-700 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={language === 'ar' ? 'إجمالي الصفوف' : 'Total rows'} value={stats.totalRows} />
            <Stat label={language === 'ar' ? 'صفوف صالحة' : 'Valid rows'} value={stats.validRows} accent="green" />
            <Stat label={language === 'ar' ? 'مكرر (اسم أو ماركة/موديل)' : 'Duplicates'} value={stats.duplicateTotal} />
            <Stat label={language === 'ar' ? 'بدون صورة' : 'Missing images'} value={stats.missingImages} />
            <Stat label={language === 'ar' ? 'سعر ناقص' : 'Missing price'} value={stats.missingPrices} />
            <Stat label={language === 'ar' ? 'فئات' : 'Categories'} suffix={stats.categories.slice(0, 4).join(', ') + (stats.categories.length > 4 ? '…' : '') || '—'} />
            <Stat
              label={language === 'ar' ? 'تصنيفات فرعية' : 'Subcategories'}
              suffix={stats.subcategories.slice(0, 4).join(', ') + (stats.subcategories.length > 4 ? '…' : '') || '—'}
            />
          </div>
        )}

        {importProgress && (
          <p className="mt-3 text-xs font-semibold text-gray-600">
            {language === 'ar' ? 'التقدّم: ' : 'Progress: '}
            {importProgress.done}/{importProgress.total}
          </p>
        )}

        {importLogs.ok + importLogs.failed > 0 && (
          <div className="mt-3 text-xs font-semibold text-gray-700">
            <span className="text-green-700">✓ {importLogs.ok}</span>
            {importLogs.failed > 0 && <span className="ms-3 text-red-700">✗ {importLogs.failed}</span>}
          </div>
        )}

        <div className="mt-4 flex gap-3">
          <button type="button" className="btn-primary text-xs" disabled={busy || stats.validRows === 0} onClick={() => void runImport()}>
            {busy ? (language === 'ar' ? 'جاري الاستيراد…' : 'Importing…') : language === 'ar' ? 'استيراد صفوف المعاينة' : 'Import preview rows'}
          </button>
          {busy && <span className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-gray-950" />}
        </div>

        {previewRows.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-wide text-gray-500">
                <tr>
                  {[language === 'ar' ? '#' : '#', language === 'ar' ? 'الاسم' : 'name', language === 'ar' ? 'السعر' : 'price', language === 'ar' ? 'الحالة' : 'status'].map((h) => (
                    <th key={h} className="px-3 py-2 text-start">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {previewRows.slice(0, 120).map((row) => (
                  <tr key={row.index} className={row.valid ? '' : 'bg-red-50/70'}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-400">{row.index}</td>
                    <td className="max-w-[280px] truncate px-3 py-2 font-semibold">{row.record.name}</td>
                    <td className="px-3 py-2">{formatPrice(parseNumberLoose(row.record.price, 0), language)}</td>
                    <td className="px-3 py-2 text-xs">
                      {row.valid ? (
                        <span className="rounded-full bg-green-50 px-2 py-0.5 font-bold text-green-800">{language === 'ar' ? 'جاهز' : 'Ready'}</span>
                      ) : (
                        <span className="text-red-700">{row.skipReason}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {previewRows.length > 120 && (
              <p className="mt-2 text-xs text-gray-500">
                {language === 'ar' ? `عرض أول 120 صفًا من ${previewRows.length}.` : `Showing first 120 of ${previewRows.length} rows.`}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  suffix,
  accent,
}: {
  label: string;
  value?: string | number;
  suffix?: string;
  accent?: 'green';
}) {
  return (
    <div>
      <p className={accent === 'green' ? 'text-[11px] text-green-800' : 'text-[11px] text-gray-600'}>{label}</p>
      <p className="mt-0.5 truncate text-[12px] font-black text-gray-900">{suffix !== undefined ? suffix : value ?? '—'}</p>
    </div>
  );
}
