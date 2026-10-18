'use client';

import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, Trash2, UserMinus, Zap } from 'lucide-react';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';
import { normalizeProduct } from '@/lib/storefront';
import { auditCatalogImageSignals, listDemoCandidates } from '@/lib/catalogQuality';
import type { Product } from '@/types';

type OpenConfirmModal = (config: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  onConfirm: null | (() => Promise<void> | void);
}) => void;

interface CatalogQualitySectionProps {
  language: 'en' | 'ar';
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  assertAdminWriteAccess: (table: string, operation: 'insert' | 'update' | 'delete' | 'upload') => Promise<void>;
  openConfirmModal: OpenConfirmModal;
  showMessage: (msg: string) => void;
}

export default function CatalogQualitySection({
  language,
  products,
  setProducts,
  assertAdminWriteAccess,
  openConfirmModal,
  showMessage,
}: CatalogQualitySectionProps) {
  const [demoSelected, setDemoSelected] = useState<Record<string, boolean>>({});
  const [auditSelected, setAuditSelected] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  const demoRows = useMemo(() => listDemoCandidates(products), [products]);

  const auditRows = useMemo(
    () =>
      products
        .map((product) => {
          const audit = auditCatalogImageSignals(product);
          return { product, audit };
        })
        .filter(({ audit }) => audit.proposeNeedsReview && audit.issues.length > 0)
        .sort((a, b) => b.audit.issues.length - a.audit.issues.length),
    [products],
  );

  const toggleDemoSelect = useCallback((id: string, value: boolean) => {
    setDemoSelected((s) => ({ ...s, [id]: value }));
  }, []);

  const toggleAuditSelect = useCallback((id: string, value: boolean) => {
    setAuditSelected((s) => ({ ...s, [id]: value }));
  }, []);

  const demoSelectedIds = useMemo(
    () => demoRows.filter((r) => demoSelected[r.product.id]).map((r) => r.product.id),
    [demoRows, demoSelected],
  );

  const auditSelectedIds = useMemo(
    () => auditRows.filter((r) => auditSelected[r.product.id]).map((r) => r.product.id),
    [auditRows, auditSelected],
  );

  function demoSelectAll(flag: boolean) {
    const next: Record<string, boolean> = {};
    demoRows.forEach((row) => {
      next[row.product.id] = flag;
    });
    setDemoSelected(next);
  }

  function auditSelectAll(flag: boolean) {
    const next: Record<string, boolean> = {};
    auditRows.forEach((row) => {
      next[row.product.id] = flag;
    });
    setAuditSelected(next);
  }

  async function applyImageAudit(ids: string[]) {
    setBusy(true);
    try {
      await assertAdminWriteAccess('products', 'update');

      for (const id of ids) {
        const p = products.find((x) => x.id === id);
        if (!p) continue;

        const audit = auditCatalogImageSignals(p);
        const imageQualityCombined = audit.imageQualitySuggested.trim() || p.imageQuality || null;
        const auditExtended = (p as Product & {
          image_flags?: string[];
          image_score?: number;
        });

        const patchFull = {
          image_status: 'needs_review' as const,
          needs_review: true,
          image_quality: imageQualityCombined,
          image_flags: Array.from(new Set([...(auditExtended.image_flags ?? []), ...audit.issues])),
          image_score: (auditExtended.image_score ?? audit.issues.length * 10) || 0,
        };

        const patchFallback = {
          needs_review: true,
          image_status: 'needs_review',
        };
        const patchMinimal = { needs_review: true };

        let rowOut: Record<string, unknown> | null = null;
        for (const body of [patchFull, patchFallback, patchMinimal]) {
          const res = await adminFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            cache: 'no-store',
          });
          const j = (await res.json().catch(() => ({}))) as { product?: Record<string, unknown>; code?: string };
          if (res.ok && j.product) {
            rowOut = j.product;
            break;
          }
          if (j.code !== '42703') {
            break;
          }
        }

        if (rowOut) {
          setProducts((curr) =>
            curr.map((item) => (item.id === id ? normalizeProduct(rowOut as Record<string, unknown>) : item)),
          );
        }
      }

      showMessage(
        language === 'ar'
          ? `تمت معالجة ${ids.length} منتجًا.`
          : `Updated ${ids.length} product(s).`,
      );
      setAuditSelected({});
    } catch (e) {
      showMessage(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  function requestDeactivateDemo(ids: string[]) {
    if (!ids.length) return;

    openConfirmModal({
      title: language === 'ar' ? 'إلغاء تفعيل المنتجات' : 'Deactivate selected products?',
      message:
        language === 'ar'
          ? `إلغاء تفعيل ${ids.length} منتجًا؛ لن يظهر في المتجر.`
          : `Deactivate ${ids.length} selected product(s)? They will be hidden from the storefront.`,
      confirmLabel: language === 'ar' ? 'إلغاء التفعيل' : 'Deactivate',
      cancelLabel: language === 'ar' ? 'إلغاء' : 'Cancel',
      danger: false,
      async onConfirm() {
        setBusy(true);
        try {
          await assertAdminWriteAccess('products', 'update');
          const j = await adminApiJson<{ products?: Record<string, unknown>[] }>('/api/admin/products/batch', {
            method: 'POST',
            body: JSON.stringify({
              operation: 'bulk_set_active',
              ids,
              payload: { active: false },
            }),
          });
          const rows = j.products ?? [];
          const normalized = rows.map((r) => normalizeProduct(r));
          setProducts((curr) =>
            curr.map((p) => {
              const nu = normalized.find((n) => n.id === p.id);
              return nu ?? p;
            }),
          );

          showMessage(language === 'ar' ? 'تم تحديث المنتجات.' : 'Products updated.');
          setDemoSelected({});
        } catch (error) {
          throw error;
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function requestDeleteDemo(ids: string[]) {
    if (!ids.length) return;

    openConfirmModal({
      title: language === 'ar' ? 'حذف المنتجات' : 'Delete selected products?',
      message:
        language === 'ar'
          ? `سيتم حذف ${ids.length} منتجًا نهائيًا من قاعدة البيانات.`
          : `Permanently delete ${ids.length} product(s) from the database.`,
      confirmLabel: language === 'ar' ? 'حذف' : 'Delete',
      cancelLabel: language === 'ar' ? 'إلغاء' : 'Cancel',
      danger: true,
      async onConfirm() {
        setBusy(true);
        try {
          await assertAdminWriteAccess('products', 'delete');
          const delRes = await adminFetch('/api/admin/products/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operation: 'bulk_delete', ids }),
            cache: 'no-store',
          });
          const delJson = (await delRes.json().catch(() => ({}))) as { ok?: boolean; code?: string; error?: string };
          if (delRes.ok && delJson.ok) {
            setProducts((curr) => curr.filter((p) => !ids.includes(p.id)));
            showMessage(language === 'ar' ? 'تم الحذف.' : 'Deleted.');
            setDemoSelected({});
            return;
          }
          if (delJson.code !== '23503') {
            throw new Error(delJson.error || 'Delete failed.');
          }

          await assertAdminWriteAccess('products', 'update');
          const deactJson = await adminApiJson<{ products?: Record<string, unknown>[] }>('/api/admin/products/batch', {
            method: 'POST',
            body: JSON.stringify({ operation: 'bulk_deactivate_fallback', ids }),
          });
          const updatedProducts = (deactJson.products ?? []).map((row) => normalizeProduct(row));
          if (updatedProducts.length > 0) {
            const byId = new Map(updatedProducts.map((item) => [item.id, item]));
            setProducts((current) => current.map((item) => byId.get(item.id) ?? item));
          }
          showMessage('Cannot delete products linked to orders. Deactivated instead.');
          setDemoSelected({});
        } catch (e) {
          throw e instanceof Error ? e : new Error('Delete failed');
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div className="space-y-6 rounded-xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
      <div className="flex flex-wrap items-start gap-3 border-b border-amber-200/80 pb-3">
        <AlertTriangle size={22} className="shrink-0 text-amber-800" />
        <div>
          <p className="text-sm font-black text-gray-950">
            {language === 'ar' ? 'جودة الكتالوج والعروض التجريبية' : 'Catalog quality & demo cleanup'}
          </p>
          <p className="mt-1 text-xs font-semibold text-gray-600">
            {language === 'ar'
              ? 'جميع الخطوات تتطلّب تأكيدًا يدويًا؛ لا توجد عمليات آلية مخفّية.'
              : 'All destructive actions require explicit confirmation — nothing happens automatically.'}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-black uppercase tracking-wide text-gray-700">{language === 'ar' ? 'العروض التجريبية' : 'Demo / placeholder candidates'}</h3>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-gray-600">{demoRows.length}</span>
        </div>
        <p className="text-[11px] font-semibold text-gray-600">
          {language === 'ar'
            ? 'يُقيّم الاسم والصورة والوصف ومطابقة التكرار؛ راجع قبل الحذف.'
            : 'Flags generic legacy-brand (IM ZONE) rows, duplicated names, risky image URLs, and placeholder copy.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || demoRows.length === 0}
            className="btn-outline px-3 py-1 text-xs disabled:opacity-50"
            onClick={() => demoSelectAll(true)}
          >
            {language === 'ar' ? 'تحديد كل المعاينة' : 'Select visible'}
          </button>
          <button type="button" disabled={busy} className="btn-outline px-3 py-1 text-xs" onClick={() => demoSelectAll(false)}>
            {language === 'ar' ? 'إلغاء التحديد' : 'Clear selection'}
          </button>
          <button
            type="button"
            disabled={busy || !demoSelectedIds.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-700 px-3 py-1.5 text-xs font-black text-white disabled:opacity-50"
            onClick={() => void requestDeactivateDemo(demoSelectedIds)}
          >
            <UserMinus size={13} /> {language === 'ar' ? 'إلغاء التفعيل' : 'Deactivate selected'}
          </button>
          <button
            type="button"
            disabled={busy || !demoSelectedIds.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-600 bg-white px-3 py-1.5 text-xs font-black text-red-700 hover:bg-red-50 disabled:opacity-50"
            onClick={() => void requestDeleteDemo(demoSelectedIds)}
          >
            <Trash2 size={13} /> {language === 'ar' ? 'حذف المحدّد' : 'Delete selected'}
          </button>
        </div>
        <div className="max-h-[220px] overflow-auto rounded-lg border border-amber-200 bg-white">
          <table className="w-full min-w-[620px] text-xs">
            <thead className="sticky top-0 bg-amber-100/95 text-[10px] font-black uppercase text-gray-700">
              <tr>
                <th className="px-2 py-2">{language === 'ar' ? '#' : '#'}</th>
                <th className="px-2 py-2 text-start">{language === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="px-2 py-2">{language === 'ar' ? 'الأسباب' : 'Reasons'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {demoRows.slice(0, 60).map((row) => (
                <tr key={row.product.id}>
                  <td className="px-2 py-1.5 text-center align-top">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded border-gray-300"
                      checked={!!demoSelected[row.product.id]}
                      onChange={(e) => toggleDemoSelect(row.product.id, e.target.checked)}
                    />
                  </td>
                  <td className="max-w-[260px] px-2 py-1.5 align-top font-semibold text-gray-900">
                    {(row.product.name_en || row.product.name).slice(0, 90)}
                  </td>
                  <td className="px-2 py-1.5 align-top text-[10px] font-medium text-gray-600">
                    {row.reasons.join(', ')}
                  </td>
                </tr>
              ))}
              {demoRows.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center font-bold text-gray-500">
                    {language === 'ar' ? 'لا توجد مرشّحات واضحة.' : 'No strong demo signatures detected.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {demoRows.length > 60 && (
            <p className="border-t border-amber-100 px-3 py-2 text-[10px] font-semibold text-gray-600">
              {language === 'ar' ? `عرض أول 60 من ${demoRows.length}.` : `Showing first 60 of ${demoRows.length}.`}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3 border-t border-amber-200/80 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-black uppercase tracking-wide text-gray-700">{language === 'ar' ? 'تدقيق الصور (هجائي)' : 'Image audit (heuristic)'}</h3>
          <Zap size={14} className="text-amber-800" />
        </div>
        <p className="text-[11px] font-semibold text-gray-600">
          {language === 'ar'
            ? 'يعتمد على مسار الرابط وبيانات image_quality؛ ليس تحليل بكسل.'
            : 'Rule-based URLs + typed fields — not ML/pixel scanning. Applies image_status needs_review + needs_review when you confirm.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || auditRows.length === 0} className="btn-outline px-3 py-1 text-xs disabled:opacity-50" onClick={() => auditSelectAll(true)}>
            {language === 'ar' ? 'تحديد الكل' : 'Select all flagged'}
          </button>
          <button type="button" disabled={busy} className="btn-outline px-3 py-1 text-xs" onClick={() => auditSelectAll(false)}>
            {language === 'ar' ? 'مسح' : 'Clear'}
          </button>
          <button
            type="button"
            disabled={busy || auditSelectedIds.length === 0}
            className="rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-black text-white disabled:opacity-50"
            onClick={() => void applyImageAudit(auditSelectedIds)}
          >
            {language === 'ar' ? 'تطبيق المراجعة على المحدّد' : 'Apply review flags'}
          </button>
        </div>

        <div className="max-h-[220px] overflow-auto rounded-lg border border-amber-200 bg-white">
          <table className="w-full min-w-[620px] text-xs">
            <thead className="sticky top-0 bg-amber-100/95 text-[10px] font-black uppercase text-gray-700">
              <tr>
                <th className="px-2 py-2"> </th>
                <th className="px-2 py-2 text-start">{language === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="px-2 py-2">{language === 'ar' ? 'الإشارات' : 'Signals'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {auditRows.slice(0, 80).map((row) => (
                <tr key={row.product.id}>
                  <td className="px-2 py-1.5 text-center align-top">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded border-gray-300"
                      checked={!!auditSelected[row.product.id]}
                      onChange={(e) => toggleAuditSelect(row.product.id, e.target.checked)}
                    />
                  </td>
                  <td className="max-w-[240px] px-2 py-1.5 align-top font-semibold text-gray-900">
                    {(row.product.name_en || row.product.name).slice(0, 80)}
                  </td>
                  <td className="max-w-[360px] px-2 py-1.5 align-top text-[10px] font-medium text-gray-600">{row.audit.issues.slice(0, 6).join(' · ')}</td>
                </tr>
              ))}
              {auditRows.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center font-bold text-gray-500">
                    {language === 'ar' ? 'لا مشاكل ظاهرة.' : 'Nothing flagged.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
