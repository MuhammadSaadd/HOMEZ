'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { adminApiJson } from '@/lib/adminApiClient';
import {
  DEFAULT_HOMEPAGE_SETTINGS,
  MAX_FEATURED,
  type HomepageSectionKey,
  type HomepageSettings,
} from '@/lib/storefrontSettings';

type Candidate = { id: string; sku: string; brand: string; model: string; name_en: string; name_ar: string; price: number; stock_count: number; image: string | null };

const LABELS: Record<HomepageSectionKey, [string, string]> = {
  hero: ['Hero carousel (banners)', 'الشرائح الرئيسية (البانرات)'],
  brands: ['Explore our brands', 'اكتشف الماركات'],
  featured: ['Featured products', 'منتجات مختارة'],
  trust: ['Cash on delivery / support line', 'سطر الدفع عند الاستلام والدعم'],
};

/** Owner-only homepage controls: section toggles and order, announcement strip, intro, featured products. */
export default function HomepageSettingsPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [s, setS] = useState<HomepageSettings>(DEFAULT_HOMEPAGE_SETTINGS);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ settings: HomepageSettings; products: Candidate[] }>('/api/admin/storefront-settings');
      setS(r.settings);
      setCandidates(r.products ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load settings.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const byId = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? candidates.filter((c) => `${c.brand} ${c.model} ${c.name_en} ${c.name_ar} ${c.sku}`.toLowerCase().includes(q)) : candidates;
    return list.filter((c) => !s.featured_ids.includes(c.id)).slice(0, 30);
  }, [candidates, query, s.featured_ids]);

  const move = (arr: string[], i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    const next = [...arr];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await adminApiJson<{ settings: HomepageSettings }>('/api/admin/storefront-settings', { method: 'PUT', body: JSON.stringify(s) });
      setS(r.settings);
      setNotice(tx('Saved. The storefront updates within a few seconds.', 'تم الحفظ. الموقع هيتحدث خلال ثواني.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  const a = s.announcement;
  const setA = (patch: Partial<HomepageSettings['announcement']>) => setS({ ...s, announcement: { ...a, ...patch } });

  return (
    <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="text-base font-black text-gray-950">{tx('Homepage layout', 'تخطيط الصفحة الرئيسية')}</h3>

      <section>
        <p className="mb-2 text-sm font-bold text-gray-800">{tx('Sections (top to bottom)', 'الأقسام (من فوق لتحت)')}</p>
        <ul className="space-y-2">
          {s.order.map((key, i) => (
            <li key={key} className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2">
              <input
                id={`sec-${key}`}
                type="checkbox"
                checked={s.sections[key]}
                onChange={(e) => setS({ ...s, sections: { ...s.sections, [key]: e.target.checked } })}
              />
              <label htmlFor={`sec-${key}`} className="flex-1 text-sm font-semibold text-gray-800">{ar ? LABELS[key][1] : LABELS[key][0]}</label>
              <button type="button" aria-label="Move up" className="rounded p-1 hover:bg-gray-100" onClick={() => setS({ ...s, order: move(s.order, i, -1) as HomepageSectionKey[] })}><ArrowUp size={16} /></button>
              <button type="button" aria-label="Move down" className="rounded p-1 hover:bg-gray-100" onClick={() => setS({ ...s, order: move(s.order, i, 1) as HomepageSectionKey[] })}><ArrowDown size={16} /></button>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-gray-500">{tx('Hiding a section never deletes products or categories.', 'إخفاء قسم مش بيمسح أي منتجات أو أقسام.')}</p>
      </section>

      <section className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <input type="checkbox" checked={a.enabled} onChange={(e) => setA({ enabled: e.target.checked })} />
          {tx('Show moving announcement strip', 'إظهار شريط الإعلان المتحرك')}
        </label>
        <input className="input-field w-full" maxLength={240} value={a.text_en} onChange={(e) => setA({ text_en: e.target.value })} placeholder="Announcement (English)" />
        <input className="input-field w-full" maxLength={240} dir="rtl" value={a.text_ar} onChange={(e) => setA({ text_ar: e.target.value })} placeholder="الإعلان (عربي)" />
        <div className="flex flex-wrap gap-3">
          <input className="input-field flex-1" value={a.href} onChange={(e) => setA({ href: e.target.value })} placeholder="/products" aria-label={tx('Link (path on this site)', 'الرابط')} />
          <select className="input-field" value={a.speed} onChange={(e) => setA({ speed: e.target.value as HomepageSettings['announcement']['speed'] })} aria-label={tx('Speed', 'السرعة')}>
            <option value="slow">{tx('Slow', 'بطيء')}</option>
            <option value="normal">{tx('Normal', 'عادي')}</option>
            <option value="fast">{tx('Fast', 'سريع')}</option>
          </select>
        </div>
      </section>

      <label className="flex items-center gap-2 text-sm font-bold text-gray-800">
        <input type="checkbox" checked={s.intro_enabled} onChange={(e) => setS({ ...s, intro_enabled: e.target.checked })} />
        {tx('Show the short homeX intro once per visit', 'إظهار مقدمة homeX القصيرة مرة واحدة لكل زيارة')}
      </label>

      <section className="space-y-2">
        <p className="text-sm font-bold text-gray-800">{tx(`Featured products (up to ${MAX_FEATURED}; priced and in stock)`, `منتجات مختارة (حتى ${MAX_FEATURED}؛ عليها سعر ومتوفرة)`)}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input-field" maxLength={80} value={s.featured_title_en} onChange={(e) => setS({ ...s, featured_title_en: e.target.value })} aria-label="Section title (English)" />
          <input className="input-field" maxLength={80} dir="rtl" value={s.featured_title_ar} onChange={(e) => setS({ ...s, featured_title_ar: e.target.value })} aria-label="عنوان القسم" />
        </div>
        {s.featured_ids.length === 0 ? (
          <p className="text-xs text-gray-500">{tx('None picked: the site shows a mix of priced, in-stock products from different brands.', 'مفيش اختيار: الموقع هيعرض منتجات متنوعة عليها سعر ومتوفرة.')}</p>
        ) : null}
        <ul className="space-y-1">
          {s.featured_ids.map((id, i) => {
            const c = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-2 rounded border border-gray-200 px-2 py-1 text-sm">
                {c?.image ? <img src={c.image} alt="" className="h-8 w-8 rounded object-contain" /> : null}
                <span className="flex-1">{c ? `${c.brand} ${c.model} — ${ar ? c.name_ar : c.name_en}` : tx('(no longer eligible)', '(لم يعد متاحًا)')}</span>
                <button type="button" aria-label="Move up" onClick={() => setS({ ...s, featured_ids: move(s.featured_ids, i, -1) })}><ArrowUp size={14} /></button>
                <button type="button" aria-label="Move down" onClick={() => setS({ ...s, featured_ids: move(s.featured_ids, i, 1) })}><ArrowDown size={14} /></button>
                <button type="button" className="text-red-600" onClick={() => setS({ ...s, featured_ids: s.featured_ids.filter((x) => x !== id) })}>{tx('Remove', 'شيل')}</button>
              </li>
            );
          })}
        </ul>
        {s.featured_ids.length < MAX_FEATURED ? (
          <>
            <input className="input-field w-full" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Search products to add…', 'دور على منتج تضيفه…')} />
            <ul className="max-h-60 space-y-1 overflow-auto">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1 text-start text-sm hover:bg-gray-50" onClick={() => setS({ ...s, featured_ids: [...s.featured_ids, c.id] })}>
                    {c.image ? <img src={c.image} alt="" className="h-8 w-8 rounded object-contain" /> : null}
                    <span className="flex-1">{c.brand} {c.model} — {ar ? c.name_ar : c.name_en}</span>
                    <span className="text-xs text-gray-500">{Number(c.price).toLocaleString()} EGP · {c.stock_count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      {error ? <p className="text-sm font-semibold text-red-600" role="alert">{error}</p> : null}
      {notice ? <p className="text-sm font-semibold text-green-700" role="status">{notice}</p> : null}
      <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
        {busy ? tx('Saving…', 'جاري الحفظ…') : tx('Save homepage settings', 'حفظ إعدادات الصفحة الرئيسية')}
      </button>
    </div>
  );
}
