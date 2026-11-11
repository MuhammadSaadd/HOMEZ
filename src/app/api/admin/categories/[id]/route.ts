import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { CATEGORY_ADMIN } from '@/lib/server/adminSnapshotSelect';
import { revalidateStorefrontCategories } from '@/lib/server/storefrontCacheInvalidation';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim();
  if (!id) return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;

  const raw = parsed.data as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof raw.name_en === 'string') patch.name_en = raw.name_en.trim().slice(0, 500);
  if (typeof raw.name_ar === 'string') patch.name_ar = raw.name_ar.trim().slice(0, 500);
  if (typeof raw.parent_slug === 'string') patch.parent_slug = raw.parent_slug.trim().slice(0, 200);
  else if (raw.parent_slug === null) patch.parent_slug = null;
  if (typeof raw.is_active === 'boolean') patch.is_active = raw.is_active;
  if (Number.isInteger(raw.sort_order) && Number(raw.sort_order) >= 0 && Number(raw.sort_order) < 100000) patch.sort_order = Number(raw.sort_order);

  if (!Object.keys(patch).length) {
    return NextResponse.json({ ok: false, error: 'No valid fields.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  // Products reference a subcategory by its English name (and a parent by slug): renaming or moving one in use would detach them.
  if ('name_en' in patch || 'parent_slug' in patch) {
    const { data: cur } = await admin.from('categories').select('slug,parent_slug,name_en').eq('id', id).maybeSingle();
    if (cur?.parent_slug && (patch.name_en !== undefined && patch.name_en !== cur.name_en || patch.parent_slug !== undefined && patch.parent_slug !== cur.parent_slug)) {
      const { count } = await admin.from('products').select('id', { count: 'exact', head: true })
        .is('deleted_at', null).eq('category_slug', cur.parent_slug).ilike('category', String(cur.name_en ?? ''));
      if ((count ?? 0) > 0) return NextResponse.json({ ok: false, error: `This subcategory has ${count} product(s); its English name and parent cannot change without moving them.` }, { status: 409 });
    }
  }
  const { data, error } = await admin.from('categories').update(patch).eq('id', id).select(CATEGORY_ADMIN).maybeSingle();
  if (error || !data) {
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not update category.' }, { status: 400 });
  }
  revalidateStorefrontCategories();
  return NextResponse.json({ ok: true, category: data });
}

export async function DELETE(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim();
  if (!id) return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const { error } = await admin.from('categories').delete().eq('id', id);
  if (error) {
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not delete category.' }, { status: 400 });
  }
  revalidateStorefrontCategories();
  return NextResponse.json({ ok: true });
}
