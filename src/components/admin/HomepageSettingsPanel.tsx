'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';
import {
  DEFAULT_HOMEPAGE_SETTINGS,
  MAX_FEATURED,
  SECTION_MAX,
  MERCH_KEYS,
  TICKER_SECONDS,
  type HomepageSectionKey,
  type HomepageSettings,
  type MerchKey,
  type MerchSection,
} from '@/lib/storefrontSettings';

type Candidate = {
  offer_kind?: 'discount' | 'market' | null;
  id: string; sku: string; brand: string; model: string; name_en: string; name_ar: string; price: number; old_price_egp: number | null;
  stock_count: number; image: string | null; category_parent: string | null;
};

const LABELS: Record<HomepageSectionKey, [string, string]> = {
  hero: ['Hero banners', 'البانرات الرئيسية'],
  brands: ['Explore our brands', 'اكتشف الماركات'],
  coffee: ['Coffee corner', 'ركن القهوة'],
  picks: ['November Picks (homepage shows 6)', 'اختيارات نوفمبر (الرئيسية بتعرض 6)'],
  justadded: ['Just added', 'وصل جديد'],
  offers: ['November countdown strip (links to Offers)', 'شريط العد التنازلي لنوفمبر (رابط للعروض)'],
  kitchen: ['Kitchen essentials', 'أساسيات المطبخ'],
  personal: ['Personal care picks', 'اختيارات العناية الشخصية'],
  featured: ['Featured products (extra rail)', 'منتجات مختارة (شريط إضافي)'],
  trust: ['Cash on delivery / support line', 'سطر الدفع عند الاستلام والدعم'],
};
const DEPT: Record<MerchKey, string[] | null> = {
  coffee: ['Coffee Machines'], picks: ['Coffee Machines', 'Kitchen Appliances'], kitchen: ['Kitchen Appliances'], personal: ['Personal Care'], offers: null, justadded: null,
};

function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const next = [...arr];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Searchable product picker; ids keep their order. */
function ProductPicker({ ids, onChange, candidates, max, ar }: { ids: string[]; onChange: (ids: string[]) => void; candidates: Candidate[]; max: number; ar: boolean }) {
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return candidates.filter((c) => !ids.includes(c.id) && (!s || `${c.brand} ${c.model} ${c.name_en} ${c.name_ar} ${c.sku}`.toLowerCase().includes(s))).slice(0, 25);
  }, [candidates, ids, q]);
  return (
    <div className="space-y-1">
      {ids.length === 0 ? <p className="text-xs text-gray-500">{ar ? 'مفيش اختيار: الموقع بيختار تلقائيًا منتجات عليها سعر ومتوفرة.' : 'Nothing picked: the site chooses priced, in-stock products automatically.'}</p> : null}
      <ul className="space-y-1">
        {ids.map((id, i) => {
          const c = byId.get(id);
          return (
            <li key={id} className="flex items-center gap-2 rounded border border-gray-200 px-2 py-1 text-sm">
              {c?.image ? <img src={c.image} alt="" className="h-8 w-8 rounded object-contain" /> : null}
              <span className="flex-1">{c ? `${c.brand} ${c.model} — ${ar ? c.name_ar : c.name_en}` : ar ? '(لم يعد متاحًا — هيتخفي)' : '(no longer eligible — hidden)'}</span>
              <button type="button" aria-label="Move up" onClick={() => onChange(move(ids, i, -1))}><ArrowUp size={14} /></button>
              <button type="button" aria-label="Move down" onClick={() => onChange(move(ids, i, 1))}><ArrowDown size={14} /></button>
              <button type="button" className="text-red-600" onClick={() => onChange(ids.filter((x) => x !== id))}>{ar ? 'شيل' : 'Remove'}</button>
            </li>
          );
        })}
      </ul>
      {ids.length < max ? (
        <>
          <input className="input-field w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ar ? 'دور على منتج تضيفه…' : 'Search products to add…'} />
          <ul className="max-h-48 space-y-0.5 overflow-auto">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1 text-start text-sm hover:bg-gray-50" onClick={() => onChange([...ids, c.id])}>
                  {c.image ? <img src={c.image} alt="" className="h-7 w-7 rounded object-contain" /> : null}
                  <span className="flex-1">{c.brand} {c.model} — {ar ? c.name_ar : c.name_en}</span>
                  <span className="text-xs text-gray-500">{Number(c.price).toLocaleString()} EGP · {c.stock_count}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** Owner-only homepage controls: section order/visibility, merchandising sections, announcement and intro. */
export default function HomepageSettingsPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [s, setS] = useState<HomepageSettings>(DEFAULT_HOMEPAGE_SETTINGS);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [offers, setOffers] = useState(0);
  const [breakdown, setBreakdown] = useState<{ discounts: number; market: number }>({ discounts: 0, market: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ settings: HomepageSettings; products: Candidate[]; offers: number; offer_breakdown?: { discounts: number; market: number } }>('/api/admin/storefront-settings');
      setS(r.settings);
      setCandidates(r.products ?? []);
      setOffers(r.offers ?? 0);
      setBreakdown(r.offer_breakdown ?? { discounts: 0, market: 0 });
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load settings.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const update = (next: HomepageSettings) => {
    setS(next);
    setDirty(true);
    setNotice('');
  };
  const setMerch = (k: MerchKey, patch: Partial<MerchSection>) => update({ ...s, merch: { ...s.merch, [k]: { ...s.merch[k], ...patch } } });
  const a = s.announcement;
  const setA = (patch: Partial<HomepageSettings['announcement']>) => update({ ...s, announcement: { ...a, ...patch } });

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await adminApiJson<{ settings: HomepageSettings }>('/api/admin/storefront-settings', { method: 'PUT', body: JSON.stringify(s) });
      setS(r.settings);
      setDirty(false);
      setNotice(tx('Saved. The homepage updates within a few seconds.', 'تم الحفظ. الصفحة الرئيسية هتتحدث خلال ثواني.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadImage(k: MerchKey, file: File) {
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', 'mobile');
    try {
      const res = await adminFetch('/api/admin/banners/upload', { method: 'POST', body: fd });
      const j = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !j.url) throw new Error(j.error || 'Upload failed.');
      setMerch(k, { image_url: j.url });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    }
  }

  /** Products already picked in another section are not offered again (no duplicates on the homepage). */
  const usedElsewhere = (k: MerchKey) => new Set(MERCH_KEYS.filter((x) => x !== k).flatMap((x) => s.merch[x].product_ids));
  const candidatesFor = (k: MerchKey) => {
    const taken = usedElsewhere(k);
    const depts = DEPT[k];
    return candidates.filter((c) => !taken.has(c.id) && (k === 'offers' ? Boolean(c.offer_kind) : !depts || depts.includes(c.category_parent ?? '')));
  };
  const text = (ar ? a.text_ar : a.text_en) || a.text_en;
  const renderMerch = (k: MerchKey, open = false) => {
        const m = s.merch[k];
    return (
      <details key={k} className="border-b border-gray-100 py-3 last:border-0" open={open}>
        <summary className="cursor-pointer text-sm font-bold text-gray-800">{ar ? LABELS[k][1] : LABELS[k][0]} — {tx('titles and products', 'العناوين والمنتجات')}</summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input className="input-field" maxLength={80} value={m.title_en} onChange={(e) => setMerch(k, { title_en: e.target.value })} aria-label="Title (English)" placeholder="Title (English)" />
          <input className="input-field" maxLength={80} dir="rtl" value={m.title_ar} onChange={(e) => setMerch(k, { title_ar: e.target.value })} aria-label="العنوان" placeholder="العنوان" />
          <input className="input-field" maxLength={160} value={m.subtitle_en} onChange={(e) => setMerch(k, { subtitle_en: e.target.value })} aria-label="Subtitle (English)" placeholder="Subtitle (English)" />
          <input className="input-field" maxLength={160} dir="rtl" value={m.subtitle_ar} onChange={(e) => setMerch(k, { subtitle_ar: e.target.value })} aria-label="العنوان الفرعي" placeholder="العنوان الفرعي" />
          <input className="input-field sm:col-span-2" value={m.cta_href} onChange={(e) => setMerch(k, { cta_href: e.target.value })} aria-label={tx('Button link (path on this site)', 'رابط الزر')} placeholder="/products?category=…" />
        </div>
        {k === 'coffee' ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {m.image_url ? <img src={m.image_url} alt="" className="h-16 w-24 rounded object-cover" /> : <span className="text-xs text-gray-500">{tx('No image: the first machine’s photo is used.', 'مفيش صورة: بتتعرض صورة أول ماكينة.')}</span>}
            <label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">
              {tx('Upload image', 'رفع صورة')}
              <input type="file" accept="image/webp,image/jpeg,image/png" className="sr-only" onChange={(e) => e.target.files?.[0] && void uploadImage(k, e.target.files[0])} />
            </label>
            {m.image_url ? <button type="button" className="text-xs text-red-600" onClick={() => setMerch(k, { image_url: '' })}>{tx('Remove image', 'شيل الصورة')}</button> : null}
          </div>
        ) : null}
        <p className="mt-3 text-xs font-semibold text-gray-700">
          {k === 'offers' ? tx('Products (only items with an active market comparison of 5%+ or a genuine homeX discount can be picked; empty = biggest savings first)', 'المنتجات (بس اللي عليها مقارنة سوق فعالة 5% أو أكتر أو خصم homeX حقيقي؛ لو فاضي = أكبر توفير الأول)') : tx(`Products (up to ${SECTION_MAX[k]}; priced and in stock)`, `المنتجات (حتى ${SECTION_MAX[k]}؛ عليها سعر ومتوفرة)`)}
        </p>
        {k === 'picks' ? (
          <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-gray-700">
            {tx('Layout', 'الشكل')}
            <select className="input-field py-1" value={m.layout} onChange={(e) => setMerch(k, { layout: e.target.value as 'grid' | 'rail' })}>
              <option value="grid">{tx('Grid (desktop), swipe row (phone)', 'شبكة (كمبيوتر)، صف بيتسحب (موبايل)')}</option>
              <option value="rail">{tx('Horizontal rail', 'شريط أفقي')}</option>
            </select>
          </label>
        ) : null}
        <ProductPicker ids={m.product_ids} onChange={(ids) => setMerch(k, { product_ids: ids })} candidates={candidatesFor(k)} max={SECTION_MAX[k]} ar={ar} />
      </details>
    );
  };


  const H = ({ n, title, hint }: { n: number; title: string; hint?: string }) => (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-900 text-[11px] font-bold text-white">{n}</span>
      <h4 className="text-sm font-black text-gray-950">{title}</h4>
      {hint ? <p className="w-full text-xs text-gray-500">{hint}</p> : null}
    </div>
  );

  return (
    <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <h3 className="text-base font-black text-gray-950">{tx('Homepage settings', 'إعدادات الصفحة الرئيسية')}</h3>
        <a href="/" target="_blank" rel="noopener" className="text-sm font-semibold text-blue-700 underline">{tx('Open the live homepage', 'افتح الصفحة الرئيسية')}</a>
      </div>

      <section className="p-4">
        <H n={2} title={tx('Section order and visibility', 'ترتيب الأقسام وظهورها')} hint={tx('Top to bottom. Hiding a section never deletes products. A section with fewer than 2 eligible products hides itself.', 'من فوق لتحت. إخفاء قسم مش بيمسح منتجات. القسم اللي فيه أقل من منتجين متاحين بيتخفي لوحده.')} />
        <ol className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {s.order.map((key, i) => (
            <li key={key} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 ${s.sections[key] ? '' : 'bg-gray-50 text-gray-400'}`}>
              <span className="w-5 text-xs font-bold text-gray-400" dir="ltr">{i + 1}</span>
              <input id={`sec-${key}`} type="checkbox" checked={s.sections[key]} onChange={(e) => update({ ...s, sections: { ...s.sections, [key]: e.target.checked } })} />
              <label htmlFor={`sec-${key}`} className="min-w-0 flex-1 text-sm font-semibold">{ar ? LABELS[key][1] : LABELS[key][0]}</label>
              {key === 'offers' ? (
                <span className={`text-xs font-semibold ${offers ? 'text-green-700' : 'text-amber-700'}`}>
                  {offers
                    ? tx(`${offers} eligible (${breakdown.market} market, ${breakdown.discounts} discounts)`, `${offers} مؤهل (${breakdown.market} سوق، ${breakdown.discounts} خصم)`)
                    : tx('0 eligible — hidden on the site', '0 مؤهل — مخفي من الموقع')}
                </span>
              ) : null}
              <span className="ms-auto flex">
                <button type="button" aria-label="Move up" disabled={i === 0} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30" onClick={() => update({ ...s, order: move(s.order, i, -1) })}><ArrowUp size={16} /></button>
                <button type="button" aria-label="Move down" disabled={i === s.order.length - 1} className="rounded p-1.5 hover:bg-gray-100 disabled:opacity-30" onClick={() => update({ ...s, order: move(s.order, i, 1) })}><ArrowDown size={16} /></button>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="p-4">
        <H n={3} title={tx('Featured products', 'المنتجات المختارة')} />
        <p className="py-2 text-xs text-gray-500">{tx('The homepage shows a compact countdown strip linking to the Offers page; offer products are listed on /offers.', 'الرئيسية بتعرض شريط عد تنازلي صغير بيودّي لصفحة العروض؛ منتجات العروض موجودة في /offers.')}</p>
        <details className="border-b border-gray-100 py-3 last:border-0">
          <summary className="cursor-pointer text-sm font-bold text-gray-800">{ar ? LABELS.featured[1] : LABELS.featured[0]}</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input className="input-field" maxLength={80} value={s.featured_title_en} onChange={(e) => update({ ...s, featured_title_en: e.target.value })} aria-label="Section title (English)" />
            <input className="input-field" maxLength={80} dir="rtl" value={s.featured_title_ar} onChange={(e) => update({ ...s, featured_title_ar: e.target.value })} aria-label="عنوان القسم" />
          </div>
          <div className="mt-2"><ProductPicker ids={s.featured_ids} onChange={(ids) => update({ ...s, featured_ids: ids })} candidates={candidates} max={MAX_FEATURED} ar={ar} /></div>
        </details>
      </section>

      <section className="p-4">
        <H n={4} title={tx('November Picks', 'اختيارات نوفمبر')} />
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <input type="checkbox" checked={s.countdown_enabled} onChange={(e) => update({ ...s, countdown_enabled: e.target.checked })} />
          {tx('Show the November countdown strip (homepage, in the Offers position; ends 30 Nov 2026, 11:59 PM Cairo and hides itself afterwards — market comparisons are not affected)',
            'إظهار شريط العد التنازلي لنوفمبر (في مكان العروض بالرئيسية؛ بينتهي 30 نوفمبر 2026 الساعة 11:59 مساءً بتوقيت القاهرة وبيختفي بعدها — مقارنات السوق مش بتتأثر)')}
        </label>
        {renderMerch('picks')}
      </section>

      <section className="p-4">
        <H n={5} title={tx('Remaining homepage content', 'باقي محتوى الصفحة الرئيسية')} />
        {(['coffee', 'kitchen', 'personal', 'justadded'] as MerchKey[]).map((k) => renderMerch(k))}
        <details className="py-3">
          <summary className="cursor-pointer text-sm font-bold text-gray-800">{tx('Announcement strip and intro', 'شريط الإعلان والمقدمة')}</summary>
          <div className="space-y-2 py-3">
            <label className="flex items-center gap-2 text-sm font-bold text-gray-800">
              <input type="checkbox" checked={a.enabled} onChange={(e) => setA({ enabled: e.target.checked })} />
              {tx('Moving announcement strip', 'شريط الإعلان المتحرك')}
            </label>
            <input className="input-field w-full" maxLength={240} value={a.text_en} onChange={(e) => setA({ text_en: e.target.value })} placeholder="Announcement (English)" />
            <input className="input-field w-full" maxLength={240} dir="rtl" value={a.text_ar} onChange={(e) => setA({ text_ar: e.target.value })} placeholder="الإعلان (عربي)" />
            <div className="flex flex-wrap gap-3">
              <input className="input-field flex-1" value={a.href} onChange={(e) => setA({ href: e.target.value })} placeholder="/products" aria-label={tx('Link (path on this site, optional)', 'الرابط (اختياري)')} />
              <select className="input-field" value={a.speed} onChange={(e) => setA({ speed: e.target.value as HomepageSettings['announcement']['speed'] })} aria-label={tx('Speed', 'السرعة')}>
                <option value="slow">{tx('Slow', 'بطيء')}</option>
                <option value="normal">{tx('Normal', 'عادي')}</option>
                <option value="fast">{tx('Fast', 'سريع')}</option>
              </select>
            </div>
            {a.enabled && text ? (
              <div>
                <p className="mb-1 text-xs font-semibold text-gray-500">{tx('Preview', 'معاينة')}</p>
                <div className="hx-ticker rounded bg-store-navy text-[13px] font-medium text-white" aria-hidden>
                  <div className="hx-ticker-track" dir={ar ? 'rtl' : 'ltr'} style={{ animationDuration: `${TICKER_SECONDS[a.speed]}s` }}>
                    {[0, 1].map((g) => (
                      <div key={g} className="hx-ticker-group">{[0, 1, 2].map((i) => <span key={i} className="hx-ticker-item">{text}</span>)}</div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
          <label className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <input type="checkbox" checked={s.intro_enabled} onChange={(e) => update({ ...s, intro_enabled: e.target.checked })} />
            {tx('Show the short homeX intro once per visit', 'إظهار مقدمة homeX القصيرة مرة واحدة لكل زيارة')}
          </label>
        </details>
      </section>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-b-xl bg-white/95 p-4 backdrop-blur">
        {error ? <p className="w-full text-sm font-semibold text-red-600" role="alert">{error}</p> : null}
        {notice ? <p className="w-full text-sm font-semibold text-green-700" role="status">{notice}</p> : null}
        <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? tx('Saving…', 'جاري الحفظ…') : tx('Save homepage settings', 'حفظ إعدادات الصفحة الرئيسية')}
        </button>
        {dirty ? (
          <button type="button" className="text-sm text-gray-600 underline" onClick={() => { if (window.confirm(tx('Discard unsaved changes?', 'تلغي التغييرات اللي متحفظتش؟'))) void load(); }}>
            {tx('Discard changes', 'إلغاء التغييرات')}
          </button>
        ) : null}
        {dirty ? <span className="text-xs font-semibold text-amber-700">{tx('Unsaved changes', 'تغييرات لم تُحفظ')}</span> : null}
      </div>
    </div>
  );
}
