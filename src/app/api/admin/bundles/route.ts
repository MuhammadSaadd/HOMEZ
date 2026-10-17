import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';

export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const admin = getAdminServiceSupabase();

  async function hydrate(select: string) {
    const { data: bundles, error } = await admin.from('bundles').select(select).order('sort_order', { ascending: true });
    if (error) return { rows: [] as Record<string, unknown>[], error };
    const out: Record<string, unknown>[] = [];
    for (const b of (bundles ?? []) as unknown[]) {
      const bid = String((b as Record<string, unknown>).id ?? '');
      if (!bid) continue;
      const { data: items } = await admin
        .from('bundle_items')
        .select('id,product_id,role,sort_order')
        .eq('bundle_id', bid)
        .order('sort_order', { ascending: true });
      out.push({
        ...(b as Record<string, unknown>),
        items: items ?? [],
      });
    }
    return { rows: out, error: undefined as undefined };
  }

  let sel = [
    'id',
    'title',
    'description',
    'discount_type',
    'discount_value',
    'is_active',
    'sort_order',
    'bundle_price_egp',
    'created_at',
  ].join(',');
  let { rows, error } = await hydrate(sel);

  if (error && ((error as { code?: string }).code === '42703' || String(error.message).includes('bundle_price_egp'))) {
    sel = ['id', 'title', 'description', 'discount_type', 'discount_value', 'is_active', 'sort_order', 'created_at'].join(',');
    const retry = await hydrate(sel);
    rows = retry.rows;
    error = retry.error;
  }

  if (error) {
    const code = (error as { code?: string }).code;
    if (code === '42P01') {
      return NextResponse.json({ ok: false, error: 'The bundles table is not installed in the database yet.', code }, { status: 404 });
    }
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not load bundles.' }, { status: 400 });
  }

  return NextResponse.json({ ok: true, bundles: rows });
}

export async function POST(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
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
    title?: string | null;
    description?: string | null;
    is_active?: boolean;
    sort_order?: number;
    discount_type?: string | null;
    discount_value?: number | null;
    bundle_price_egp?: number | null;
    items?: { product_id: string; role?: string | null; sort_order?: number }[];
  };

  const admin = getAdminServiceSupabase();

  type InsRow = {
    title: string | null;
    description?: string | null;
    is_active: boolean;
    sort_order?: number;
    discount_type?: string | null;
    discount_value?: number | null;
    bundle_price_egp?: number | null;
  };

  const ins: InsRow = {
    title: raw?.title?.trim() ?? 'New bundle',
    description: raw?.description ?? null,
    is_active: raw?.is_active !== false,
    sort_order: typeof raw?.sort_order === 'number' ? Math.floor(raw.sort_order) : 99,
    discount_type: raw?.discount_type ?? null,
    discount_value: typeof raw?.discount_value === 'number' ? raw.discount_value : null,
    bundle_price_egp:
      typeof raw?.bundle_price_egp === 'number' && Number.isFinite(raw.bundle_price_egp) ? raw.bundle_price_egp : null,
  };

  async function insertRow(row: InsRow) {
    return admin.from('bundles').insert(row).select('id').maybeSingle();
  }

  let { data: inserted, error } = await insertRow(ins);
  if (
    error
    && (String(error.message).includes('bundle_price_egp') || (error as { code?: string }).code === '42703')
  ) {
    const { bundle_price_egp: _x, ...rest } = ins;
    const retry = await insertRow(rest as InsRow);
    inserted = retry.data;
    error = retry.error;
  }

  if (error || !inserted?.id) {
    if ((error as { code?: string })?.code === '42P01') {
      return NextResponse.json({ ok: false, error: 'Bundles table not installed.', code: '42P01' }, { status: 404 });
    }
    return NextResponse.json({ ok: false, error: 'Could not create bundle.' }, { status: 400 });
  }

  const bundleId = String(inserted.id);
  const items = Array.isArray(raw?.items) ? raw!.items : [];
  if (items.length) {
    const rows = items.map((it, i) => ({
      bundle_id: bundleId,
      product_id: it.product_id.trim(),
      role: typeof it.role === 'string' && it.role.trim() ? it.role.trim() : null,
      sort_order: typeof it.sort_order === 'number' ? Math.floor(it.sort_order) : i,
    }));
    const insItems = await admin.from('bundle_items').insert(rows);
    if (insItems.error && process.env.NODE_ENV !== 'production') console.warn(insItems.error);
  }

  return NextResponse.json({ ok: true, id: bundleId });
}
