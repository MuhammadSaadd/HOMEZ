import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { MAX_ACTIVE_BANNERS, validateBannerInput } from '@/lib/banners';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, ctx: Ctx) {
  const params = await ctx.params;
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  if (!UUID_RE.test(params.id)) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const v = validateBannerInput((parsed.data ?? {}) as Record<string, unknown>, process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
  if (!v.ok) return NextResponse.json({ ok: false, error: v.errors.join(' ') }, { status: 400 });
  if (!Object.keys(v.row).length) return NextResponse.json({ ok: false, error: 'Nothing to update.' }, { status: 400 });
  try {
    const admin = getAdminServiceSupabase();
    if (v.row.is_active === true) {
      const { data: live } = await admin.from('homepage_banners').select('id').eq('is_active', true).neq('id', params.id);
      if ((live ?? []).length >= MAX_ACTIVE_BANNERS) {
        return NextResponse.json({ ok: false, error: `Up to ${MAX_ACTIVE_BANNERS} banners can be shown at once.` }, { status: 400 });
      }
    }
    const { data, error } = await admin.from('homepage_banners').update(v.row).eq('id', params.id).select('*').maybeSingle();
    if (error) return NextResponse.json({ ok: false, error: 'Could not update banner.' }, { status: 400 });
    if (!data) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
    revalidateStorefrontHomepage();
    return NextResponse.json({ ok: true, banner: data });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  const params = await ctx.params;
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  if (!UUID_RE.test(params.id)) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  try {
    const { error } = await getAdminServiceSupabase().from('homepage_banners').delete().eq('id', params.id);
    if (error) return NextResponse.json({ ok: false, error: 'Could not delete banner.' }, { status: 400 });
    revalidateStorefrontHomepage();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
