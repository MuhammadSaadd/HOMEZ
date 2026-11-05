'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';
import { MAX_ACTIVE_BANNERS, type AdminBanner } from '@/lib/banners';

type Draft = {
  title_en: string;
  title_ar: string;
  subtitle_en: string;
  subtitle_ar: string;
  cta_label_en: string;
  cta_label_ar: string;
  cta_href: string;
  desktop_image: string;
  mobile_image: string;
  is_active: boolean;
  starts_at: string;
  ends_at: string;
};

const EMPTY: Draft = {
  title_en: '', title_ar: '', subtitle_en: '', subtitle_ar: '', cta_label_en: '', cta_label_ar: '', cta_href: '',
  desktop_image: '', mobile_image: '', is_active: false, starts_at: '', ends_at: '',
};

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromBanner(b: AdminBanner): Draft {
  return {
    title_en: b.title_en, title_ar: b.title_ar, subtitle_en: b.subtitle_en, subtitle_ar: b.subtitle_ar,
    cta_label_en: b.cta_label_en, cta_label_ar: b.cta_label_ar, cta_href: b.cta_href,
    desktop_image: b.desktop_image, mobile_image: b.mobile_image ?? '', is_active: b.is_active,
    starts_at: toLocalInput(b.starts_at), ends_at: toLocalInput(b.ends_at),
  };
}

function payload(d: Draft) {
  return {
    ...d,
    starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null,
    ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null,
  };
}

function liveState(b: AdminBanner): 'live' | 'scheduled' | 'ended' | 'off' {
  if (!b.is_active) return 'off';
  const now = Date.now();
  if (b.starts_at && new Date(b.starts_at).getTime() > now) return 'scheduled';
  if (b.ends_at && new Date(b.ends_at).getTime() <= now) return 'ended';
  return 'live';
}

export default function HomepageBannersPanel({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [role, setRole] = useState<string | null>(null);
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [offers, setOffers] = useState<number | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await adminApiJson<{ banners: AdminBanner[] }>('/api/admin/banners');
      setBanners(r.banners ?? []);
      adminApiJson<{ offers: number }>('/api/admin/storefront-settings').then((x) => setOffers(x.offers ?? 0)).catch(() => setOffers(null));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load banners.');
    }
  }, []);

  useEffect(() => {
    fetch('/api/admin-session', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((j: { role?: string }) => {
        setRole(j.role ?? 'none');
        if (j.role === 'owner') void load();
      })
      .catch(() => setRole('none'));
  }, [load]);

  if (role !== 'owner') {
    return (
      <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-gray-600">
        {role === null ? tx('Checking access…', 'جارٍ التحقق من الصلاحيات…') : tx('Only the owner can manage homepage banners.', 'إدارة بانرات الصفحة الرئيسية متاحة للمالك فقط.')}
      </p>
    );
  }

  async function upload(kind: 'desktop' | 'mobile', file: File | undefined) {
    if (!file) return;
    setError('');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError(tx('Use a JPEG, PNG or WebP image.', 'استخدم صورة JPEG أو PNG أو WebP.'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(tx('Image must be under 4 MB.', 'يجب أن تكون الصورة أقل من 4 ميجابايت.'));
      return;
    }
    setBusy(`upload-${kind}`);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      const res = await adminFetch('/api/admin/banners/upload', { method: 'POST', body: fd });
      const j = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !j.url) throw new Error(j.error || 'Upload failed.');
      setDraft((d) => ({ ...d, [kind === 'desktop' ? 'desktop_image' : 'mobile_image']: j.url! }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setError('');
    setNotice('');
    if (!draft.desktop_image) {
      setError(tx('Upload a desktop banner image first.', 'ارفع صورة البانر للكمبيوتر أولاً.'));
      return;
    }
    setBusy('save');
    try {
      if (editing === 'new') {
        await adminApiJson('/api/admin/banners', { method: 'POST', body: JSON.stringify(payload(draft)) });
      } else if (editing) {
        await adminApiJson(`/api/admin/banners/${editing}`, { method: 'PATCH', body: JSON.stringify(payload(draft)) });
      }
      setEditing(null);
      setDraft(EMPTY);
      setNotice(tx('Saved. The homepage updates within a minute.', 'تم الحفظ. تتحدث الصفحة الرئيسية خلال دقيقة.'));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(null);
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setError('');
    setBusy(id);
    try {
      await adminApiJson(`/api/admin/banners/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update.');
    } finally {
      setBusy(null);
    }
  }

  async function move(i: number, delta: -1 | 1) {
    const j = i + delta;
    if (j < 0 || j >= banners.length) return;
    const a = banners[i];
    const b = banners[j];
    setBusy(a.id);
    setError('');
    try {
      await adminApiJson(`/api/admin/banners/${a.id}`, { method: 'PATCH', body: JSON.stringify({ sort_order: j }) });
      await adminApiJson(`/api/admin/banners/${b.id}`, { method: 'PATCH', body: JSON.stringify({ sort_order: i }) });
      // Normalise the remaining order so positions stay unique.
      await Promise.all(
        banners.map((x, k) => (x.id === a.id || x.id === b.id || x.sort_order === k
          ? null
          : adminApiJson(`/api/admin/banners/${x.id}`, { method: 'PATCH', body: JSON.stringify({ sort_order: k }) }))),
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reorder.');
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm(tx('Delete this banner?', 'حذف هذا البانر؟'))) return;
    setBusy(id);
    try {
      await adminApiJson(`/api/admin/banners/${id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete.');
    } finally {
      setBusy(null);
    }
  }

  const liveCount = banners.filter((b) => b.is_active).length;
  const field = (k: keyof Draft, label: string, opts: { max?: number; dir?: 'rtl' | 'ltr'; placeholder?: string } = {}) => (
    <label className="block text-xs font-semibold text-gray-700">
      {label}
      <input
        className="input-base mt-1 text-sm"
        value={String(draft[k] ?? '')}
        maxLength={opts.max}
        dir={opts.dir}
        placeholder={opts.placeholder}
        onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
      />
    </label>
  );

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 md:p-5" aria-labelledby="banners-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="banners-title" className="text-base font-bold text-gray-900">{tx('Homepage banners', 'بانرات الصفحة الرئيسية')}</h3>
          <p className="text-xs text-gray-600">
            {tx(
              `Desktop artwork 2400 × 900 px (8:3). Optional mobile artwork 1200 × 1500 px (4:5). Up to ${MAX_ACTIVE_BANNERS} enabled. With no enabled banner, a homeX brand slide is shown.`,
              `صورة الكمبيوتر 2400 × 900 بكسل (8:3). صورة الموبايل اختيارية 1200 × 1500 بكسل (4:5). حتى ${MAX_ACTIVE_BANNERS} بانرات مفعلة. بدون بانر مفعل تظهر شريحة homeX التعريفية.`,
            )}
          </p>
        </div>
        <button type="button" className="btn-primary" disabled={!!busy} onClick={() => { setEditing('new'); setDraft(EMPTY); setError(''); }}>
          <ImagePlus size={15} aria-hidden /> {tx('Add banner', 'إضافة بانر')}
        </button>
      </div>

      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{notice}</p> : null}

      <ul className="space-y-2">
        {banners.map((b, i) => {
          const st = liveState(b);
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-2">
              <img src={b.desktop_image} alt="" className="h-14 w-36 rounded object-cover" loading="lazy" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900">{b.title_en || b.title_ar || tx('(image only)', '(صورة فقط)')}</p>
                <p className="text-xs text-gray-500">
                  <span className={`me-2 rounded px-1.5 py-0.5 font-semibold ${st === 'live' ? 'bg-emerald-100 text-emerald-800' : st === 'scheduled' ? 'bg-sky-100 text-sky-800' : 'bg-gray-100 text-gray-600'}`}>
                    {st === 'live' ? tx('Live', 'ظاهر') : st === 'scheduled' ? tx('Scheduled', 'مجدول') : st === 'ended' ? tx('Ended', 'منتهي') : tx('Disabled', 'معطل')}
                  </span>
                  {b.cta_href ? <span dir="ltr">{b.cta_href}</span> : null}
                </p>
                {offers === 0 && /offer|friday|sale|deal|عرض|عروض|خصم/i.test(`${b.title_en} ${b.title_ar} ${b.cta_href} ${b.desktop_image}`) ? (
                  <p className="mt-1 text-xs font-semibold text-amber-700" role="note">
                    {tx('This slide advertises offers, but no product has a genuine discount yet. Keep it disabled until offer prices are set.', 'البانر ده بيعلن عن عروض، لكن مفيش منتج عليه خصم حقيقي لسه. خليه معطل لحد ما أسعار العروض تتحدد.')}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-1">
                <button type="button" className="btn-outline px-2 py-1" disabled={!!busy || i === 0} onClick={() => void move(i, -1)} aria-label={tx('Move up', 'تحريك لأعلى')}><ArrowUp size={14} /></button>
                <button type="button" className="btn-outline px-2 py-1" disabled={!!busy || i === banners.length - 1} onClick={() => void move(i, 1)} aria-label={tx('Move down', 'تحريك لأسفل')}><ArrowDown size={14} /></button>
                <button
                  type="button"
                  className="btn-outline px-2 py-1 text-xs"
                  disabled={!!busy || (!b.is_active && liveCount >= MAX_ACTIVE_BANNERS)}
                  onClick={() => void patch(b.id, { is_active: !b.is_active })}
                >
                  {b.is_active ? tx('Disable', 'تعطيل') : tx('Enable', 'تفعيل')}
                </button>
                <button type="button" className="btn-outline px-2 py-1 text-xs" disabled={!!busy} onClick={() => { setEditing(b.id); setDraft(fromBanner(b)); setError(''); }}>
                  {tx('Edit', 'تعديل')}
                </button>
                <button type="button" className="btn-outline px-2 py-1 text-red-700" disabled={!!busy} onClick={() => void remove(b.id)} aria-label={tx('Delete', 'حذف')}><Trash2 size={14} /></button>
              </div>
            </li>
          );
        })}
        {!banners.length ? <li className="text-sm text-gray-500">{tx('No banners yet.', 'لا توجد بانرات بعد.')}</li> : null}
      </ul>

      {editing ? (
        <div className="space-y-3 rounded-lg border border-slate-300 bg-slate-50 p-3">
          <p className="text-sm font-bold text-gray-900">{editing === 'new' ? tx('New banner', 'بانر جديد') : tx('Edit banner', 'تعديل البانر')}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {(['desktop', 'mobile'] as const).map((kind) => {
              const url = kind === 'desktop' ? draft.desktop_image : draft.mobile_image;
              return (
                <div key={kind} className="rounded-lg border border-dashed border-slate-300 bg-white p-2">
                  <p className="text-xs font-semibold text-gray-700">
                    {kind === 'desktop' ? tx('Desktop image (required)', 'صورة الكمبيوتر (مطلوبة)') : tx('Mobile image (optional)', 'صورة الموبايل (اختيارية)')}
                  </p>
                  {url ? <img src={url} alt="" className={`mt-2 w-full rounded object-cover ${kind === 'desktop' ? 'aspect-[8/3]' : 'aspect-[4/5] max-h-48 w-auto'}`} /> : null}
                  <div className="mt-2 flex items-center gap-2">
                    <label className="btn-outline cursor-pointer px-3 py-1 text-xs">
                      {busy === `upload-${kind}` ? tx('Uploading…', 'جارٍ الرفع…') : url ? tx('Replace', 'استبدال') : tx('Upload', 'رفع')}
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!busy} onChange={(e) => void upload(kind, e.target.files?.[0])} />
                    </label>
                    {kind === 'mobile' && url ? (
                      <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setDraft((d) => ({ ...d, mobile_image: '' }))}>{tx('Remove', 'إزالة')}</button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {field('title_en', tx('Title / image description (English). Shown on the slide only with a subtitle or button text', 'العنوان / وصف الصورة (إنجليزي). بيظهر على البانر بس مع عنوان فرعي أو نص زر'), { max: 120, dir: 'ltr' })}
            {field('title_ar', tx('Title / image description (Arabic)', 'العنوان / وصف الصورة (عربي)'), { max: 120, dir: 'rtl' })}
            {field('subtitle_en', tx('Supporting text (English)', 'نص إضافي بالإنجليزية'), { max: 240, dir: 'ltr' })}
            {field('subtitle_ar', tx('Supporting text (Arabic)', 'نص إضافي بالعربية'), { max: 240, dir: 'rtl' })}
            {field('cta_label_en', tx('Button label (English)', 'نص الزر بالإنجليزية'), { max: 40, dir: 'ltr', placeholder: 'Shop now' })}
            {field('cta_label_ar', tx('Button label (Arabic)', 'نص الزر بالعربية'), { max: 40, dir: 'rtl', placeholder: 'تسوق الآن' })}
            {field('cta_href', tx('Link (page on this store)', 'الرابط (صفحة في المتجر)'), { max: 500, dir: 'ltr', placeholder: '/products?q=braun' })}
            <label className="flex items-center gap-2 self-end text-sm font-semibold text-gray-700">
              <input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))} />
              {tx('Enabled', 'مفعل')}
            </label>
            <label className="block text-xs font-semibold text-gray-700">
              {tx('Start (optional)', 'البداية (اختياري)')}
              <input type="datetime-local" className="input-base mt-1 text-sm" value={draft.starts_at} onChange={(e) => setDraft((d) => ({ ...d, starts_at: e.target.value }))} />
            </label>
            <label className="block text-xs font-semibold text-gray-700">
              {tx('End (optional)', 'النهاية (اختياري)')}
              <input type="datetime-local" className="input-base mt-1 text-sm" value={draft.ends_at} onChange={(e) => setDraft((d) => ({ ...d, ends_at: e.target.value }))} />
            </label>
          </div>
          <p className="text-xs text-gray-600">
            {tx('Use only real promotions. Text over the image is optional; leave titles empty if the artwork already contains text.', 'استخدم عروضًا حقيقية فقط. النص فوق الصورة اختياري؛ اترك العناوين فارغة إذا كانت الصورة تحتوي على نص.')}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-primary" disabled={!!busy} onClick={() => void save()}>{busy === 'save' ? tx('Saving…', 'جارٍ الحفظ…') : tx('Save banner', 'حفظ البانر')}</button>
            <button type="button" className="btn-outline" disabled={!!busy} onClick={() => { setEditing(null); setDraft(EMPTY); }}>{tx('Cancel', 'إلغاء')}</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
