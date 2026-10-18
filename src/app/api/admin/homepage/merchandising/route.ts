import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_BULK_JSON_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';

function clampStr(v: unknown, max: number): string | null {
  if (v === null || v === undefined) return null;
  const s = typeof v === 'string' ? v.trim() : String(v).trim();
  if (!s) return null;
  return s.slice(0, max);
}

function sanitizeRow(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const sk = clampStr(r.section_key, 120);
  if (!sk || !['hero', 'promo_banner', 'installment_bar'].includes(sk)) return null;

  const out: Record<string, unknown> = { section_key: sk };

  const typeStr = clampStr(r.type, 80);
  if (typeStr) out.type = typeStr;

  const titleStr = clampStr(r.title, 2000);
  out.title = titleStr ?? '';

  const sub = clampStr(r.subtitle, 4000);
  if (sub) out.subtitle = sub;

  for (const k of ['image', 'desktop_image', 'mobile_image', 'button_label', 'badge'] as const) {
    const mx = k.includes('image') ? 4096 : 2000;
    const s = clampStr(r[k], mx);
    if (s) out[k] = s;
    else out[k] = null;
  }

  for (const k of ['button_url', 'link_url'] as const) {
    const s = clampStr(r[k], 4096);
    if (s) out[k] = s;
    else out[k] = null;
  }

  if (typeof r.metadata === 'object' && r.metadata !== null && !Array.isArray(r.metadata)) {
    out.metadata = r.metadata as Record<string, unknown>;
  } else {
    out.metadata = null;
  }

  out.is_active = typeof r.is_active === 'boolean' ? r.is_active : true;

  const so = Number(r.sort_order);
  out.sort_order = Number.isFinite(so) ? Math.floor(so) : 0;

  return out;
}

function toLegacyPayload(rows: Record<string, unknown>[]) {
  return rows.map((row) => ({
    section_key: row.section_key,
    title: row.title ?? '',
    subtitle: row.subtitle ?? null,
    image: row.image ?? null,
    button_label: row.button_label ?? null,
    button_url: row.button_url ?? null,
    is_active: row.is_active ?? true,
    sort_order: row.sort_order ?? 0,
  }));
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const parsed = await parseJsonBody(request, ADMIN_BULK_JSON_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.data as { rows?: unknown } | null;
  const rawRows = raw?.rows;
  if (!Array.isArray(rawRows)) {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const rows = rawRows.map(sanitizeRow).filter(Boolean) as Record<string, unknown>[];
  if (!rows.length) {
    return NextResponse.json({ ok: false, error: 'No valid rows.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const { error: deleteError } = await admin.from('homepage_sections').delete().in('section_key', ['hero', 'promo_banner', 'installment_bar']);
  const delCode = (deleteError as { code?: string })?.code;
  if (deleteError && delCode !== '42P01') {
    if (process.env.NODE_ENV !== 'production') console.warn(deleteError);
    return NextResponse.json({ ok: false, error: 'Could not reset homepage merchandising rows.' }, { status: 400 });
  }

  // The delete already changed public data; invalidate even if a following insert fails.
  revalidateStorefrontHomepage();

  let { error: insertError } = await admin.from('homepage_sections').insert(rows);
  if (insertError && (insertError as { code?: string }).code === '42703') {
    const retry = await admin.from('homepage_sections').insert(toLegacyPayload(rows));
    insertError = retry.error ?? null;
  }

  if (insertError) {
    if (process.env.NODE_ENV !== 'production') console.warn(insertError);
    const code = (insertError as { code?: string }).code;
    if (code === '42P01') {
      return NextResponse.json({ ok: false, error: 'Homepage table is missing.', code: '42P01' }, { status: 400 });
    }
    if (code === '42703') {
      return NextResponse.json({ ok: false, error: 'Homepage columns incomplete.', code: '42703' }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: 'Could not save homepage merchandising.' }, { status: 400 });
  }

  revalidateStorefrontHomepage();
  return NextResponse.json({ ok: true });
}
