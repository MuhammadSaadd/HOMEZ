import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { CATEGORY_ADMIN } from '@/lib/server/adminSnapshotSelect';
import { revalidateStorefrontCategories } from '@/lib/server/storefrontCacheInvalidation';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';

export const dynamic = 'force-dynamic';

/** Categories with live product counts (published = active + approved + not deleted; total = not deleted). */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const admin = getAdminServiceSupabase();
  const [{ data: cats, error }, { data: prods }] = await Promise.all([
    admin.from('categories').select('id,slug,parent_slug,name_en,name_ar,is_active,sort_order').order('sort_order').order('name_en'),
    admin.from('products').select('category,category_slug,is_active,client_approved').is('deleted_at', null),
  ]);
  if (error) return NextResponse.json({ ok: false, error: 'Could not load categories.' }, { status: 400 });
  const key = (parent: string, child: string) => `${parent}|${child.trim().toLowerCase()}`;
  const pub = new Map<string, number>(); const all = new Map<string, number>();
  for (const p of prods ?? []) {
    const parent = String(p.category_slug ?? '').trim();
    const isPub = !!(p.is_active && p.client_approved);
    for (const k of [key(parent, ''), key(parent, String(p.category ?? ''))]) {
      all.set(k, (all.get(k) ?? 0) + 1);
      if (isPub) pub.set(k, (pub.get(k) ?? 0) + 1);
    }
  }
  const categories = (cats ?? []).map((c) => {
    const k = c.parent_slug ? key(c.parent_slug, c.name_en ?? '') : key(c.slug, '');
    return { ...c, published_count: pub.get(k) ?? 0, total_count: all.get(k) ?? 0 };
  });
  return NextResponse.json({ ok: true, categories }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;

  const raw = parsed.data as {
    name_en?: string;
    name_ar?: string;
    slug?: string;
    parent_slug?: string | null;
  } | null;

  const name_en = typeof raw?.name_en === 'string' ? raw.name_en.trim().slice(0, 500) : '';
  const name_ar = typeof raw?.name_ar === 'string' ? raw.name_ar.trim().slice(0, 500) : '';
  const slug = typeof raw?.slug === 'string' ? raw.slug.trim().slice(0, 200) : '';
  const parent_slug = raw?.parent_slug && typeof raw.parent_slug === 'string' ? raw.parent_slug.trim().slice(0, 200) : null;

  if (!name_en || !name_ar || !slug) {
    return NextResponse.json({ ok: false, error: 'Invalid category fields.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const { data, error } = await admin
    .from('categories')
    .insert({ name_en, name_ar, slug, parent_slug, is_active: true })
    .select(CATEGORY_ADMIN)
    .maybeSingle();

  if (error || !data) {
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not create category.' }, { status: 400 });
  }
  revalidateStorefrontCategories();
  return NextResponse.json({ ok: true, category: data });
}
