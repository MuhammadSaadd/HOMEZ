'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { adminApiJson } from '@/lib/adminApiClient';

type BundleItem = { id?: string; product_id: string; role?: string | null; sort_order?: number };

type BundleRow = {
  id: string;
  title: string | null;
  description?: string | null;
  discount_type?: string | null;
  discount_value?: number | null;
  bundle_price_egp?: number | null;
  is_active?: boolean | null;
  sort_order?: number | null;
  items?: BundleItem[];
};

interface Props {
  dashLang: 'en' | 'ar';
}

export default function AdminBundlesPanel({ dashLang }: Props) {
  const ar = dashLang === 'ar';
  const [bundles, setBundles] = useState<BundleRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<BundleRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApiJson<{ ok: boolean; bundles: BundleRow[] }>('/api/admin/bundles');
      setBundles(res.bundles ?? []);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load bundles.';
      if (message.includes('not installed') || message.includes('42P01')) {
        setError(ar ? 'جدول الحزم غير مُثبّت في قاعدة البيانات.' : 'The bundles table is not installed in the database yet.');
      } else {
        setError(message);
      }
      setBundles([]);
    }
    setLoading(false);
  }, [ar]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createBundle() {
    setSaving(true);
    setError('');
    try {
      const res = await adminApiJson<{ ok: boolean; id: string }>('/api/admin/bundles', {
        method: 'POST',
        body: JSON.stringify({ title: ar ? 'حزمة جديدة' : 'New bundle', is_active: false, sort_order: 99 }),
      });
      if (res?.id) await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Create failed.');
    }
    setSaving(false);
  }

  async function saveEdit(row: BundleRow) {
    setSaving(true);
    setError('');
    try {
      await adminApiJson(`/api/admin/bundles/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: row.title,
          description: row.description ?? null,
          sort_order: row.sort_order ?? 0,
          is_active: row.is_active !== false,
          discount_type: row.discount_type ?? null,
          discount_value: row.discount_value ?? null,
          bundle_price_egp: row.bundle_price_egp ?? null,
        }),
      });
      const m = row.items?.find((i) => (i.role ?? '').toLowerCase() === 'machine') ?? row.items?.[0];
      const a = row.items?.find((i) => (i.role ?? '').toLowerCase() === 'addon') ?? row.items?.[1];
      const items: BundleItem[] = [];
      if (m?.product_id?.trim()) items.push({ product_id: m.product_id.trim(), role: 'machine', sort_order: 0 });
      if (a?.product_id?.trim()) items.push({ product_id: a.product_id.trim(), role: 'addon', sort_order: 1 });
      if (items.length) {
        await adminApiJson(`/api/admin/bundles/${encodeURIComponent(row.id)}/items`, {
          method: 'PUT',
          body: JSON.stringify({ items }),
        });
      }
      setEdit(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    }
    setSaving(false);
  }

  async function toggleActive(row: BundleRow) {
    const next = row.is_active !== false ? false : true;
    try {
      await adminApiJson(`/api/admin/bundles/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: next }),
      });
      setBundles((prev) => prev.map((b) => (b.id === row.id ? { ...b, is_active: next } : b)));
    } catch (e) {
      setError(e instanceof Error ? e.message : ar ? 'تعذر التحديث' : 'Update failed.');
    }
  }

  function openEdit(b: BundleRow) {
    const items = [...(b.items ?? [])];
    const machine = items.find((i) => (i.role ?? '').toLowerCase() === 'machine') ?? items[0];
    const addon = items.find((i) => (i.role ?? '').toLowerCase() === 'addon') ?? items[1];
    setEdit({
      ...b,
      items: [
        { product_id: machine?.product_id ?? '', role: 'machine', sort_order: 0 },
        { product_id: addon?.product_id ?? '', role: 'addon', sort_order: 1 },
      ],
    });
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black text-gray-950">{ar ? 'الحزم' : 'Bundles'}</h2>
          <p className="text-xs font-semibold text-gray-500">
            {ar
              ? 'أنشئ حزمة، ثم عيّن معرّفي المنتج (ماكينة + ملحق) وسعر الحزمة اختياري.'
              : 'Create a bundle; set machine + add-on product IDs and optional bundle price (EGP).'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} disabled={loading} className="btn-outline px-3 py-1.5 text-xs">
            {ar ? 'تحديث' : 'Refresh'}
          </button>
          <button type="button" onClick={() => void createBundle()} disabled={saving || !!error} className="btn-primary px-3 py-1.5 text-xs">
            {ar ? 'إضافة حزمة' : 'New bundle'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          {error}
        </div>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> {ar ? 'جارٍ التحميل…' : 'Loading…'}
        </p>
      ) : bundles.length === 0 && !error ? (
        <p className="text-sm text-gray-600">{ar ? 'لا توجد حزم بعد.' : 'No bundles yet.'}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2 text-left">{ar ? 'العنوان' : 'Title'}</th>
                <th className="px-3 py-2 text-left">{ar ? 'سعر الحزمة' : 'Bundle EGP'}</th>
                <th className="px-3 py-2 text-left">{ar ? 'الترتيب' : 'Sort'}</th>
                <th className="px-3 py-2 text-left">Active</th>
                <th className="px-3 py-2 text-end">{ar ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bundles.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80">
                  <td className="px-3 py-2 font-semibold text-gray-900">{b.title || b.id}</td>
                  <td className="px-3 py-2 text-gray-700" dir="ltr">
                    {typeof b.bundle_price_egp === 'number' ? b.bundle_price_egp.toFixed?.(2) ?? b.bundle_price_egp : '—'}
                  </td>
                  <td className="px-3 py-2 text-gray-700" dir="ltr">{b.sort_order ?? '—'}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => void toggleActive(b)}
                      className={`rounded-full border px-2 py-1 text-[11px] font-black ${b.is_active !== false ? 'border-green-200 bg-green-50 text-green-800' : 'border-gray-200 bg-gray-50 text-gray-600'}`}
                    >
                      {b.is_active !== false ? 'On' : 'Off'}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-end">
                    <button type="button" onClick={() => openEdit(b)} className="text-xs font-bold text-slate-900 hover:underline">
                      {ar ? 'تعديل' : 'Edit'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" role="dialog">
          <div className="max-h-[95vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-base font-black text-gray-950">{ar ? 'تعديل الحزمة' : 'Edit bundle'}</h3>
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-semibold text-gray-700">
                Title
                <input
                  value={edit.title ?? ''}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </label>
              <label className="block font-semibold text-gray-700">
                {ar ? 'سعر الحزمة (جنيه)' : 'Bundle price (EGP)'}{' '}
                <span className="font-normal text-gray-400">{ar ? '(اختياري)' : '(optional)'}</span>
                <input
                  type="number"
                  value={edit.bundle_price_egp ?? ''}
                  onChange={(e) =>
                    setEdit({ ...edit, bundle_price_egp: e.target.value === '' ? undefined : Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </label>
              <label className="block font-semibold text-gray-700">
                Sort order
                <input
                  type="number"
                  value={edit.sort_order ?? 0}
                  onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </label>
              <label className="block font-semibold text-gray-700">
                Machine product UUID
                <input
                  value={edit.items?.[0]?.product_id ?? ''}
                  onChange={(e) => {
                    const items = [...(edit.items ?? [])];
                    items[0] = { ...(items[0] ?? { role: 'machine', sort_order: 0 }), product_id: e.target.value, role: 'machine' };
                    setEdit({ ...edit, items });
                  }}
                  dir="ltr"
                  className="mt-1 w-full rounded-lg border px-3 py-2 font-mono text-[11px]"
                />
              </label>
              <label className="block font-semibold text-gray-700">
                Addon product UUID (capsules/beans/accessory)
                <input
                  value={edit.items?.[1]?.product_id ?? ''}
                  onChange={(e) => {
                    const items = [...(edit.items ?? [])];
                    items[1] = { ...(items[1] ?? { role: 'addon', sort_order: 1 }), product_id: e.target.value, role: 'addon' };
                    setEdit({ ...edit, items });
                  }}
                  dir="ltr"
                  className="mt-1 w-full rounded-lg border px-3 py-2 font-mono text-[11px]"
                />
              </label>
              <label className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  checked={edit.is_active !== false}
                  onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
                />
                Active (show on storefront when both products OK)
              </label>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setEdit(null)} className="btn-outline flex-1 py-2 text-xs">
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="button" disabled={saving} onClick={() => void saveEdit(edit)} className="btn-primary flex-1 py-2 text-xs">
                {ar ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
