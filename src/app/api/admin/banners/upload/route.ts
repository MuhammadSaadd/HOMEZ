import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { assertMultipartBodySize } from '@/lib/server/httpJson';

export const runtime = 'nodejs';

const MULTIPART_BODY_MAX_BYTES = 4.4 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

function sniffRaster(b: Buffer): boolean {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true;
  if (b.length >= 8 && b.toString('hex', 0, 8) === '89504e470d0a1a0a') return true;
  return b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
}

/** Owner-only (middleware). Banner artwork: JPEG/PNG/WebP up to 4 MB, re-encoded to WebP (max 2400 px wide desktop / 1200 px mobile). */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const sizeReject = assertMultipartBodySize(request, MULTIPART_BODY_MAX_BYTES);
  if (sizeReject) return sizeReject;

  const form = await request.formData();
  const file = form.get('file');
  const kind = String(form.get('kind') ?? 'desktop') === 'mobile' ? 'mobile' : 'desktop';
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: 'Choose an image.' }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: 'Banner image must be under 4 MB.' }, { status: 400 });
  }
  const original = Buffer.from(await file.arrayBuffer());
  if (!sniffRaster(original)) return NextResponse.json({ ok: false, error: 'Only JPEG, PNG or WebP images are accepted.' }, { status: 400 });

  let out: Buffer;
  let width = 0;
  let height = 0;
  try {
    const img = sharp(original, { limitInputPixels: 40_000_000, failOn: 'error' }).rotate();
    const meta = await img.metadata();
    if ((meta.width ?? 0) < (kind === 'mobile' ? 480 : 1000)) {
      return NextResponse.json(
        { ok: false, error: kind === 'mobile' ? 'Mobile banner should be at least 480 px wide.' : 'Desktop banner should be at least 1000 px wide.' },
        { status: 400 },
      );
    }
    const { data, info } = await img
      .resize({ width: kind === 'mobile' ? 1200 : 2400, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
    out = data;
    width = info.width;
    height = info.height;
  } catch {
    return NextResponse.json({ ok: false, error: 'This image could not be read.' }, { status: 400 });
  }

  const objectPath = `banners/${randomUUID()}-${kind}.webp`;
  try {
    const admin = getAdminServiceSupabase();
    const { error } = await admin.storage.from('product-media').upload(objectPath, out, {
      contentType: 'image/webp', upsert: false, cacheControl: '31536000',
    });
    if (error) return NextResponse.json({ ok: false, error: 'Upload failed.' }, { status: 502 });
    const { data: pub } = admin.storage.from('product-media').getPublicUrl(objectPath);
    return NextResponse.json({ ok: true, url: pub.publicUrl, width, height });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
