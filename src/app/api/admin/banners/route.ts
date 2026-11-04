import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { MAX_ACTIVE_BANNERS, MAX_BANNERS, validateBannerInput } from '@/lib/banners';

export const dynamic = 'force-dynamic';

/** Owner-only (middleware: "banners" has no moderator capability). */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  try {
    const { data, error } = await getAdminServiceSupabase()
      .from('homepage_banners')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ ok: false, error: 'Could not load banners.' }, { status: 400 });
    return NextResponse.json({ ok: true, banners: data ?? [] });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const v = validateBannerInput({ ...body, desktop_image: body.desktop_image ?? '' }, process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
  if (!v.ok) return NextResponse.json({ ok: false, error: v.errors.join(' ') }, { status: 400 });
  try {
    const admin = getAdminServiceSupabase();
    const { data: existing, error: listErr } = await admin.from('homepage_banners').select('id,is_active,sort_order');
    if (listErr) return NextResponse.json({ ok: false, error: 'Could not save banner.' }, { status: 400 });
    if ((existing ?? []).length >= MAX_BANNERS) {
      return NextResponse.json({ ok: false, error: `Up to ${MAX_BANNERS} banners can be stored. Delete one first.` }, { status: 400 });
    }
    if (v.row.is_active === true && (existing ?? []).filter((b) => b.is_active).length >= MAX_ACTIVE_BANNERS) {
      return NextResponse.json({ ok: false, error: `Up to ${MAX_ACTIVE_BANNERS} banners can be shown at once.` }, { status: 400 });
    }
    const nextOrder = Math.max(-1, ...(existing ?? []).map((b) => Number(b.sort_order) || 0)) + 1;
    const { data, error } = await admin
      .from('homepage_banners')
      .insert({ sort_order: nextOrder, ...v.row })
      .select('*')
      .single();
    if (error) return NextResponse.json({ ok: false, error: 'Could not save banner.' }, { status: 400 });
    revalidateStorefrontHomepage();
    return NextResponse.json({ ok: true, banner: data });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
