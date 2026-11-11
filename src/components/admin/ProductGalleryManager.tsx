'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, RefreshCw, Star, Trash2 } from 'lucide-react';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';

type Img = { id: string; image_url: string; permission_status: string; sort_order: number };
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Product photo gallery (existing product_images rows + product-media storage). Multiple upload with previews,
 * main photo, reorder, replace one photo, remove one photo. The first photo is the main photo everywhere.
 */
export default function ProductGalleryManager({ productId, ar, onPrimaryChange, canEdit = true }: {
  productId: string; ar: boolean; onPrimaryChange?: (url: string) => void; canEdit?: boolean;
}) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [images, setImages] = useState<Img[]>([]);
  const [pending, setPending] = useState<{ file: File; url: string; error?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceId = useRef<string | null>(null);
  const base = `/api/admin/products/${encodeURIComponent(productId)}/images`;

  const update = useCallback((list: Img[]) => {
    setImages(list);
    onPrimaryChange?.(list[0]?.image_url ?? '');
  }, [onPrimaryChange]);

  useEffect(() => {
    let live = true;
    adminApiJson<{ images: Img[] }>(base).then((r) => { if (live) setImages(r.images); }).catch(() => { if (live) setMsg({ ok: false, text: tx('Could not load photos.', 'مقدرناش نحمّل الصور.') }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);
  useEffect(() => () => { pending.forEach((p) => URL.revokeObjectURL(p.url)); }, [pending]);

  function check(file: File): string | undefined {
    if (!TYPES.includes(file.type)) return tx('Only JPEG, PNG or WebP', 'JPEG أو PNG أو WebP بس');
    if (file.size > MAX_BYTES) return tx('Larger than 5 MB', 'أكبر من 5 ميجا');
    return undefined;
  }
  function choose(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list).slice(0, 10);
    setPending(files.map((file) => ({ file, url: URL.createObjectURL(file), error: check(file) })));
    setMsg(list.length > 10 ? { ok: false, text: tx('Only the first 10 photos were selected.', 'اتاخد أول 10 صور بس.') } : null);
    if (addRef.current) addRef.current.value = '';
  }

  async function send(files: File[], replace?: string) {
    setBusy(true); setMsg(null);
    try {
      const form = new FormData();
      files.forEach((f) => form.append('files', f, f.name));
      if (replace) form.append('replace', replace);
      const res = await adminFetch(base, { method: 'POST', body: form });
      const j = await res.json().catch(() => ({})) as { images?: Img[]; results?: { name: string; ok: boolean; error?: string }[]; error?: string };
      if (j.images) update(j.images);
      const failed = j.results?.filter((r) => !r.ok) ?? [];
      const ok = j.results?.filter((r) => r.ok).length ?? 0;
      if (!res.ok && !j.results) throw new Error(j.error || 'Upload failed.');
      setMsg({ ok: failed.length === 0, text: `${replace ? tx('Photo replaced', 'اتغيرت الصورة') : tx(`${ok} photo(s) added`, `اتضاف ${ok} صورة`)}${failed.length ? ` · ${failed.map((f) => f.error).join(' · ')}` : ''}` });
      setPending([]);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }

  async function mutate(init: RequestInit, url = base) {
    setBusy(true); setMsg(null);
    try {
      const r = await adminApiJson<{ images: Img[] }>(url, init);
      update(r.images);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed.' }); }
    finally { setBusy(false); }
  }
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    void mutate({ method: 'PATCH', body: JSON.stringify({ order: next.map((x) => x.id) }) });
  };
  const valid = pending.filter((p) => !p.error);

  return (
    <div className="space-y-2">
      {images.length ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className={`relative overflow-hidden rounded-lg border bg-white ${i === 0 ? 'border-brand-600 ring-1 ring-brand-600' : 'border-gray-200'}`}>
              <img src={img.image_url} alt={`${tx('Photo', 'صورة')} ${i + 1}`} className="aspect-square w-full object-contain p-1" loading="lazy" />
              {i === 0 ? <span className="absolute start-1 top-1 rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{tx('Main', 'الرئيسية')}</span> : null}
              {img.permission_status === 'not_cleared' ? <span className="absolute end-1 top-1 rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-800" title={tx('Usage rights not recorded', 'حقوق الاستخدام مش متسجلة')}>!</span> : null}
              {canEdit ? (
                <div className="flex items-center justify-between gap-0.5 border-t border-gray-100 bg-gray-50 px-1 py-1">
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30" aria-label={tx('Move earlier', 'قدّم')}><ArrowLeft size={14} className="rtl:rotate-180" /></button>
                  <button type="button" disabled={busy || i === 0} onClick={() => void mutate({ method: 'PATCH', body: JSON.stringify({ primary: img.id }) })} className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30" aria-label={tx('Make main photo', 'خليها الرئيسية')} title={tx('Make main photo', 'خليها الرئيسية')}><Star size={14} /></button>
                  <button type="button" disabled={busy} onClick={() => { replaceId.current = img.id; replaceRef.current?.click(); }} className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30" aria-label={tx('Replace photo', 'استبدل الصورة')} title={tx('Replace photo', 'استبدل الصورة')}><RefreshCw size={14} /></button>
                  <button type="button" disabled={busy} onClick={() => { if (window.confirm(tx('Remove this photo from the product?', 'تشيل الصورة دي من المنتج؟'))) void mutate({ method: 'DELETE' }, `${base}?image=${img.id}`); }} className="rounded p-1 text-red-600 hover:bg-white disabled:opacity-30" aria-label={tx('Remove photo', 'شيل الصورة')}><Trash2 size={14} /></button>
                  <button type="button" disabled={busy || i === images.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-gray-600 hover:bg-white disabled:opacity-30" aria-label={tx('Move later', 'أخّر')}><ArrowRight size={14} className="rtl:rotate-180" /></button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-500">{tx('No photos yet. Customers see a placeholder and the page is kept out of Google until a photo is added.', 'مفيش صور لسه. العميل بيشوف صورة بديلة.')}</p>}

      {canEdit ? (
        <>
          <input ref={addRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => choose(e.target.files)} />
          <input ref={replaceRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]; const id = replaceId.current; e.target.value = '';
            if (!f || !id) return;
            const err = check(f);
            if (err) { setMsg({ ok: false, text: `${f.name}: ${err}` }); return; }
            void send([f], id);
          }} />
          <button type="button" disabled={busy} onClick={() => addRef.current?.click()} className="btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-xs"><ImagePlus size={14} aria-hidden /> {tx('Add photos (up to 10 at once)', 'إضافة صور (لحد 10 مرة واحدة)')}</button>
          {pending.length ? (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-2">
              <p className="mb-1 text-xs font-bold text-gray-700">{tx('Preview before upload', 'معاينة قبل الرفع')}</p>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {pending.map((p) => (
                  <li key={p.url} className={`overflow-hidden rounded border bg-white text-[10px] ${p.error ? 'border-red-300' : 'border-gray-200'}`}>
                    <img src={p.url} alt={p.file.name} className="aspect-square w-full object-contain" />
                    <p className="truncate px-1" title={p.file.name}>{p.file.name}</p>
                    {p.error ? <p className="px-1 font-bold text-red-600">{p.error}</p> : null}
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={busy || !valid.length} onClick={() => void send(valid.map((p) => p.file))} className="btn-primary px-3 py-1.5 text-xs disabled:opacity-50">{busy ? tx('Uploading…', 'جاري الرفع…') : tx(`Upload ${valid.length} photo(s)`, `ارفع ${valid.length} صورة`)}</button>
                <button type="button" disabled={busy} onClick={() => setPending([])} className="rounded border border-gray-300 px-3 py-1.5 text-xs font-bold">{tx('Cancel', 'إلغاء')}</button>
              </div>
            </div>
          ) : null}
          <p className="text-[11px] text-gray-500">{tx('JPEG, PNG or WebP, up to 5 MB, at least 300 px. Photos are optimised automatically. Use only photos you are allowed to use (your own or the brand’s with permission).', 'JPEG أو PNG أو WebP لحد 5 ميجا. الصور بتتظبط تلقائيًا. استخدم صور مسموح لك بيها بس.')}</p>
        </>
      ) : null}
      {msg ? <p role="status" className={`text-xs font-semibold ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.text}</p> : null}
    </div>
  );
}
