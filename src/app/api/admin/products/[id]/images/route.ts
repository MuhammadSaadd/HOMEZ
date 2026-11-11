import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { assertMultipartBodySize, parseJsonBody } from '@/lib/server/httpJson';
import { processProductImage } from '@/lib/server/productImageProcessing';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';
import { UUID_RE } from '@/lib/adminSessionTokenShared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'product-media';
const MAX_FILES = 10;
const MAX_GALLERY = 20;
type Ctx = { params: Promise<{ id: string }> };
type Admin = ReturnType<typeof getAdminServiceSupabase>;
type ImageRow = { id: string; image_url: string; storage_path: string | null; permission_status: string; sort_order: number; source_url: string | null };

async function productId(context: Ctx) {
  const { id } = await Promise.resolve(context.params);
  return UUID_RE.test(id ?? '') ? id : null;
}
async function listImages(admin: Admin, id: string): Promise<ImageRow[]> {
  const { data, error } = await admin.from('product_images').select('id,image_url,storage_path,permission_status,sort_order,source_url')
    .eq('product_id', id).order('sort_order').order('created_at');
  if (error) throw new Error('Could not load images.');
  return (data ?? []) as ImageRow[];
}
/** Normalises sort_order to 0..n-1 in the given order and mirrors the main photo (first) onto the product row. */
async function syncOrder(admin: Admin, id: string, ordered: ImageRow[]) {
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].sort_order !== i) await admin.from('product_images').update({ sort_order: i }).eq('id', ordered[i].id).eq('product_id', id);
  }
  const main = ordered[0]?.image_url ?? null;
  const urls = ordered.map((r) => r.image_url);
  // images / gallery_images mirror the gallery rows (the storefront reads both), so they are kept identical.
  const patch = main
    ? { image: main, image_url: main, images: urls, gallery_images: urls, image_status: 'uploaded', needs_image: false, manual_upload_required: false }
    : { image: null, image_url: null, images: [], gallery_images: [], needs_image: true };
  await admin.from('products').update(patch).eq('id', id);
}
const audit = (admin: Admin, uid: string | null, action: string, id: string, detail: Record<string, unknown>) =>
  admin.from('admin_audit_log').insert({ actor: uid, action: `product.images_${action}`, record_table: 'products', record_id: id, detail });

export async function GET(request: NextRequest, context: Ctx) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const id = await productId(context);
  if (!id) return NextResponse.json({ ok: false, error: 'Invalid product.' }, { status: 400 });
  try {
    const admin = getAdminServiceSupabase();
    const [images, { data: p }] = await Promise.all([listImages(admin, id), admin.from('products').select('image,image_url').eq('id', id).maybeSingle()]);
    return NextResponse.json({ ok: true, images, primary: p?.image_url || p?.image || null }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Failed.' }, { status: 400 });
  }
}

/**
 * multipart: files[] (1–10, JPEG/PNG/WebP ≤5 MB each) → optimised WebP, appended to the gallery.
 * With `replace=<imageId>` exactly one file replaces that photo in place (order and the rest of the gallery kept).
 */
export async function POST(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const id = await productId(context);
  if (!id) return NextResponse.json({ ok: false, error: 'Invalid product.' }, { status: 400 });
  const tooBig = assertMultipartBodySize(request, MAX_FILES * 5 * 1024 * 1024 + 512 * 1024);
  if (tooBig) return tooBig;
  const uid = request.headers.get('x-hx-staff-id');
  const admin = getAdminServiceSupabase();
  const { data: product } = await admin.from('products').select('id,sku,image,image_url').eq('id', id).is('deleted_at', null).maybeSingle();
  if (!product) return NextResponse.json({ ok: false, error: 'Product not found.' }, { status: 404 });

  const form = await request.formData();
  const files = form.getAll('files').filter((f): f is File => f instanceof File);
  const replaceId = String(form.get('replace') ?? '');
  if (!files.length) return NextResponse.json({ ok: false, error: 'Choose at least one image.' }, { status: 400 });
  if (files.length > MAX_FILES) return NextResponse.json({ ok: false, error: `Up to ${MAX_FILES} images at a time.` }, { status: 400 });
  if (replaceId && (!UUID_RE.test(replaceId) || files.length !== 1)) return NextResponse.json({ ok: false, error: 'Replace takes exactly one image.' }, { status: 400 });

  let current = await listImages(admin, id);
  // Legacy: a main photo stored only on the product row is first added to the gallery so it is never lost.
  if (!current.length && (product.image_url || product.image)) {
    await admin.from('product_images').insert({ product_id: id, image_url: product.image_url || product.image, permission_status: 'not_cleared', sort_order: 0 });
    current = await listImages(admin, id);
  }
  if (!replaceId && current.length + files.length > MAX_GALLERY) {
    return NextResponse.json({ ok: false, error: `A product can have up to ${MAX_GALLERY} photos (${current.length} now).` }, { status: 400 });
  }
  const target = replaceId ? current.find((r) => r.id === replaceId) : null;
  if (replaceId && !target) return NextResponse.json({ ok: false, error: 'That photo no longer exists; reload.' }, { status: 409 });

  const results: { name: string; ok: boolean; error?: string; url?: string }[] = [];
  const added: ImageRow[] = [];
  let order = current.length;
  for (let n = 0; n < files.length; n++) {
    const file = files[n];
    try {
      const img = await processProductImage(file);
      const path = `products/${id}/${Date.now().toString(36)}-${n}.webp`;
      const { error: upErr } = await admin.storage.from(BUCKET).upload(path, img.bytes, { contentType: img.contentType, upsert: false, cacheControl: '31536000' });
      if (upErr) throw new Error(`${file.name}: upload failed.`);
      const url = admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      if (target) {
        const { error } = await admin.from('product_images').update({ image_url: url, storage_path: path, permission_status: 'owner_uploaded', source_url: null })
          .eq('id', target.id).eq('product_id', id);
        if (error) { await admin.storage.from(BUCKET).remove([path]); throw new Error(`${file.name}: could not save.`); }
        // The replaced file is removed only when it was an Admin upload for this product (never shared/imported media).
        if (target.storage_path?.startsWith(`products/${id}/`)) await admin.storage.from(BUCKET).remove([target.storage_path]);
      } else {
        const { data: row, error } = await admin.from('product_images')
          .insert({ product_id: id, image_url: url, storage_path: path, permission_status: 'owner_uploaded', sort_order: order++ })
          .select('id,image_url,storage_path,permission_status,sort_order,source_url').single();
        if (error || !row) { await admin.storage.from(BUCKET).remove([path]); throw new Error(`${file.name}: could not save.`); }
        added.push(row as ImageRow);
      }
      results.push({ name: file.name, ok: true, url });
    } catch (e) {
      results.push({ name: file.name, ok: false, error: e instanceof Error ? e.message : `${file.name}: failed.` });
    }
  }
  const images = await listImages(admin, id);
  await syncOrder(admin, id, images);
  await audit(admin, uid, replaceId ? 'replace' : 'upload', id, { sku: product.sku, files: results.map((r) => ({ name: r.name, ok: r.ok })), replaced: target?.image_url ?? null });
  revalidateStorefrontCatalog();
  return NextResponse.json({ ok: results.some((r) => r.ok), results, images: await listImages(admin, id) }, { status: results.some((r) => r.ok) ? 200 : 400 });
}

/** JSON {order: imageId[]} — full new order; the first image becomes the main photo. Or {primary: imageId}. */
export async function PATCH(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const id = await productId(context);
  if (!id) return NextResponse.json({ ok: false, error: 'Invalid product.' }, { status: 400 });
  const parsed = await parseJsonBody(request, 20_000);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as { order?: unknown; primary?: unknown };
  const admin = getAdminServiceSupabase();
  const current = await listImages(admin, id);
  let ordered: ImageRow[];
  if (Array.isArray(body.order)) {
    const ids = body.order.map(String);
    if (ids.length !== current.length || new Set(ids).size !== ids.length || !ids.every((x) => current.some((r) => r.id === x))) {
      return NextResponse.json({ ok: false, error: 'The gallery changed; reload and try again.' }, { status: 409 });
    }
    ordered = ids.map((x) => current.find((r) => r.id === x)!);
  } else if (typeof body.primary === 'string') {
    const main = current.find((r) => r.id === body.primary);
    if (!main) return NextResponse.json({ ok: false, error: 'That photo no longer exists; reload.' }, { status: 409 });
    ordered = [main, ...current.filter((r) => r.id !== main.id)];
  } else return NextResponse.json({ ok: false, error: 'Nothing to change.' }, { status: 400 });
  await syncOrder(admin, id, ordered);
  await audit(admin, request.headers.get('x-hx-staff-id'), 'reorder', id, { order: ordered.map((r) => r.id) });
  revalidateStorefrontCatalog();
  return NextResponse.json({ ok: true, images: await listImages(admin, id) });
}

/** ?image=<id> removes one photo from the gallery; the next photo becomes main if needed. */
export async function DELETE(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const id = await productId(context);
  const imageId = request.nextUrl.searchParams.get('image') ?? '';
  if (!id || !UUID_RE.test(imageId)) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  const admin = getAdminServiceSupabase();
  const current = await listImages(admin, id);
  const target = current.find((r) => r.id === imageId);
  if (!target) return NextResponse.json({ ok: false, error: 'That photo no longer exists; reload.' }, { status: 409 });
  const { error } = await admin.from('product_images').delete().eq('id', imageId).eq('product_id', id);
  if (error) return NextResponse.json({ ok: false, error: 'Could not remove the photo.' }, { status: 400 });
  if (target.storage_path?.startsWith(`products/${id}/`)) await admin.storage.from(BUCKET).remove([target.storage_path]);
  await syncOrder(admin, id, current.filter((r) => r.id !== imageId));
  await audit(admin, request.headers.get('x-hx-staff-id'), 'remove', id, { image_url: target.image_url, storage_path: target.storage_path, permission_status: target.permission_status });
  revalidateStorefrontCatalog();
  return NextResponse.json({ ok: true, images: await listImages(admin, id) });
}
