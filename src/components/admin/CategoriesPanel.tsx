'use client';

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { adminApiJson } from '@/lib/adminApiClient';

type Cat = { id: string; slug: string; parent_slug: string | null; name_en: string; name_ar: string; is_active: boolean; sort_order: number; published_count: number; total_count: number };

/**
 * Categories: one compact parent → subcategory list with live product counts. Edits names, order and visibility
 * of existing categories only (no deletes, no product reassignment). Empty groups are hidden unless "Show empty".
 */
export default function CategoriesPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [cats, setCats] = useState<Cat[]>([]);
  const [q, setQ] = useState('');
  const [showEmpty, setShowEmpty] = useState(false);
  const [openParents, setOpenParents] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<{ id: string; name_en: string; name_ar: string; sort_order: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [canEdit, setCanEdit] = useState(false);
  useEffect(() => {
    // Editing is owner-only on the server; the role only decides whether edit controls are shown.
    fetch('/api/admin-session', { cache: 'no-store' }).then((r) => r.json()).then((j: { role?: string }) => setCanEdit(j.role === 'owner')).catch(() => setCanEdit(false));
  }, []);
  const load = useCallback(async () => {
    try { setCats((await adminApiJson<{ categories: Cat[] }>('/api/admin/categories')).categories); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load.' }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const tree = useMemo(() => {
    const s = q.trim().toLowerCase();
    const match = (c: Cat) => !s || `${c.name_en} ${c.name_ar} ${c.slug}`.toLowerCase().includes(s);
    return cats.filter((c) => !c.parent_slug).map((p) => {
      const kids = cats.filter((c) => c.parent_slug === p.slug);
      const visibleKids = kids.filter((k) => (showEmpty || k.total_count > 0) && (match(k) || match(p)));
      return { p, kids: visibleKids, allKids: kids.length, emptyKids: kids.filter((k) => !k.total_count).length };
    }).filter(({ p, kids }) => (showEmpty || p.total_count > 0 || kids.length > 0) && (match(p) || kids.length > 0));
  }, [cats, q, showEmpty]);
  const totals = useMemo(() => ({
    parents: cats.filter((c) => !c.parent_slug).length, subs: cats.filter((c) => c.parent_slug).length,
    empty: cats.filter((c) => !c.total_count).length,
  }), [cats]);

  async function save(id: string, patch: Record<string, unknown>) {
    setBusy(true); setMsg(null);
    try {
      await adminApiJson(`/api/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setMsg({ ok: true, text: tx('Saved.', 'اتحفظ.') });
      setEdit(null);
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }

  const row = (c: Cat, depth: 0 | 1, extra?: ReactNode) => {
    const editing = edit?.id === c.id;
    const locked = depth === 1 && c.total_count > 0;
    return (
      <tr key={c.id} className={`border-t border-gray-100 ${depth === 0 ? 'bg-gray-50/60' : ''} ${c.is_active ? '' : 'text-gray-400'}`}>
        <td className={`px-2 py-1.5 ${depth ? 'ps-8' : ''}`}>
          {editing ? (
            <div className="grid gap-1 sm:grid-cols-2">
              <input aria-label={tx('English name', 'الاسم بالإنجليزي')} className="rounded border border-gray-300 px-2 py-1 text-sm disabled:bg-gray-100" value={edit.name_en} disabled={locked} title={locked ? tx('In use by products: the English name links them, so it cannot change here.', 'مستخدم في منتجات') : ''} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} />
              <input aria-label={tx('Arabic name', 'الاسم بالعربي')} dir="rtl" className="rounded border border-gray-300 px-2 py-1 text-sm" value={edit.name_ar} onChange={(e) => setEdit({ ...edit, name_ar: e.target.value })} />
            </div>
          ) : (
            <div className="flex items-center gap-1.5">{extra}<span className={depth === 0 ? 'font-black text-gray-900' : 'font-semibold text-gray-800'}>{ar ? c.name_ar || c.name_en : c.name_en}</span><span className="text-xs text-gray-400">{ar ? c.name_en : c.name_ar}</span></div>
          )}
        </td>
        <td className="px-2 py-1.5 text-end tabular-nums"><span className="font-bold">{c.published_count}</span>{c.total_count !== c.published_count ? <span className="text-xs text-gray-400"> / {c.total_count}</span> : null}</td>
        <td className="px-2 py-1.5 text-center">
          {editing ? <input aria-label={tx('Order', 'الترتيب')} inputMode="numeric" className="w-16 rounded border border-gray-300 px-1 py-1 text-sm" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: e.target.value })} /> : <span className="text-xs text-gray-500">{c.sort_order}</span>}
        </td>
        <td className="px-2 py-1.5">
          {canEdit ? (
            <button type="button" disabled={busy} onClick={() => void save(c.id, { is_active: !c.is_active })} aria-pressed={c.is_active}
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${c.is_active ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-500'}`}>{c.is_active ? tx('Visible', 'ظاهر') : tx('Hidden', 'مخفي')}</button>
          ) : <span className="text-xs">{c.is_active ? tx('Visible', 'ظاهر') : tx('Hidden', 'مخفي')}</span>}
        </td>
        <td className="whitespace-nowrap px-2 py-1.5 text-end">
          <a href={`/products?category=${encodeURIComponent(depth ? c.parent_slug ?? c.slug : c.slug)}`} target="_blank" rel="noreferrer" className="me-2 inline-flex items-center gap-0.5 text-xs font-bold text-brand-700 hover:underline">{tx('Products', 'المنتجات')} <ExternalLink size={11} aria-hidden /></a>
          {canEdit ? (editing ? (
            <>
              <button type="button" disabled={busy} onClick={() => {
                const order = Number(edit.sort_order);
                const patch: Record<string, unknown> = { name_ar: edit.name_ar };
                if (!locked && edit.name_en.trim() && edit.name_en !== c.name_en) patch.name_en = edit.name_en;
                if (Number.isInteger(order) && order >= 0 && order !== c.sort_order) patch.sort_order = order;
                void save(c.id, patch);
              }} className="rounded bg-brand-600 px-2 py-1 text-xs font-bold text-white">{tx('Save', 'حفظ')}</button>
              <button type="button" onClick={() => setEdit(null)} className="ms-1 text-xs text-gray-500 underline">{tx('Cancel', 'إلغاء')}</button>
            </>
          ) : <button type="button" onClick={() => setEdit({ id: c.id, name_en: c.name_en, name_ar: c.name_ar ?? '', sort_order: String(c.sort_order ?? 0) })} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">{tx('Edit', 'تعديل')}</button>) : null}
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Search categories…', 'دوّر في الأقسام…')} aria-label={tx('Search categories', 'بحث في الأقسام')} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-xs" />
        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600"><input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} /> {tx(`Show empty (${totals.empty})`, `إظهار الفاضي (${totals.empty})`)}</label>
        <p className="ms-auto text-xs text-gray-500">{tx(`${totals.parents} main categories · ${totals.subs} subcategories`, `${totals.parents} قسم رئيسي · ${totals.subs} قسم فرعي`)}</p>
      </div>
      {msg ? <p role="status" className={`rounded-lg px-3 py-2 text-sm font-semibold ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p> : null}
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500"><tr>
            <th className="px-2 py-2 text-start">{tx('Category', 'القسم')}</th>
            <th className="px-2 py-2 text-end" title={tx('Published products (/ all incl. unpublished)', 'منتجات منشورة / الكل')}>{tx('Products', 'المنتجات')}</th>
            <th className="px-2 py-2">{tx('Order', 'الترتيب')}</th><th className="px-2 py-2 text-start">{tx('Status', 'الحالة')}</th><th className="px-2 py-2" />
          </tr></thead>
          <tbody>
            {tree.map(({ p, kids, allKids, emptyKids }) => {
              const isOpen = openParents.has(p.id) || !!q.trim();
              return (
                <Fragment key={p.id}>
                  {row(p, 0, kids.length ? (
                    <button type="button" aria-expanded={isOpen} aria-label={tx('Show subcategories', 'إظهار الأقسام الفرعية')} onClick={() => setOpenParents((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} className="rounded p-0.5 hover:bg-gray-200">
                      <ChevronDown size={14} className={isOpen ? '' : '-rotate-90 rtl:rotate-90'} aria-hidden />
                    </button>
                  ) : <span className="inline-block w-[18px]" />)}
                  {isOpen ? kids.map((k) => row(k, 1)) : null}
                  {isOpen && !showEmpty && emptyKids > 0 ? <tr><td colSpan={5} className="ps-8 pb-1.5 text-[11px] text-gray-400">{tx(`${emptyKids} empty subcategor${emptyKids === 1 ? 'y' : 'ies'} hidden`, `${emptyKids} قسم فاضي مخفي`)}{allKids ? '' : ''}</td></tr> : null}
                </Fragment>
              );
            })}
            {!tree.length ? <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">{tx('No categories match.', 'مفيش أقسام مطابقة.')}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-gray-500">{tx('Counts: published products (grey = including unpublished). Hiding a category hides it from store navigation; its products stay unchanged. Categories are never deleted here.', 'الأرقام: منتجات منشورة. إخفاء القسم بيخفيه من قائمة المتجر بس، والمنتجات زي ما هي.')}</p>
    </div>
  );
}
