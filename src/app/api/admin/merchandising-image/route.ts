import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { assertMultipartBodySize } from '@/lib/server/httpJson';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';

export const runtime = 'nodejs';

const MULTIPART_BODY_MAX_BYTES = 6 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function sniffRaster(bytes: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'png';
  if (bytes.length >= 12 && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function safeBasename(value: string): string {
  const base = value.replace(/[/\\\\]/g, '').replace(/^\.+/, '');
  return base
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    || 'image';
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const sizeReject = assertMultipartBodySize(request, MULTIPART_BODY_MAX_BYTES);
  if (sizeReject) return sizeReject;

  const admin = getAdminServiceSupabase();

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: 'Missing file.' }, { status: 400 });
  }

  const declaredType = String(file.type ?? '').toLowerCase();
  if (declaredType.includes('svg') || declaredType === 'application/xml' || declaredType === 'image/svg+xml') {
    return NextResponse.json({ ok: false, error: 'SVG uploads are not allowed.' }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: 'Image must be between 1 byte and 5 MB.' }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffRaster(bytes);
  if (!sniffed) {
    return NextResponse.json({ ok: false, error: 'Only JPEG, PNG, or WebP images are accepted.' }, { status: 400 });
  }

  const ext = sniffed === 'jpeg' ? 'jpg' : sniffed;
  const stem = safeBasename(file.name.replace(/\.(jpe?g|png|webp)$/i, '') || 'merch');
  const objectPath = `merchandising/${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${stem}.${ext}`;

  const contentType = sniffed === 'jpeg' ? 'image/jpeg' : sniffed === 'png' ? 'image/png' : 'image/webp';

  const { error: uploadError } = await admin.storage.from('public-assets').upload(objectPath, bytes, {
    contentType,
    upsert: false,
  });
  if (uploadError) {
    return NextResponse.json({ ok: false, error: 'Upload failed.' }, { status: 400 });
  }

  const { data } = admin.storage.from('public-assets').getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    return NextResponse.json({ ok: false, error: 'Unable to generate URL.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, publicUrl: data.publicUrl });
}
