import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { pickWhitelistedProductRow } from '@/lib/server/adminProductPayload';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { adminImportSourceFieldsEnabled } from '@/lib/server/adminFeatureFlags';
import { adminProductSelectList } from '@/lib/server/adminSnapshotSelect';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

function safeError(lastErr?: unknown) {
  const code = (lastErr as { code?: string } | undefined)?.code;
  const extra = code === '42703' ? { code: '42703' as const } : {};
  return NextResponse.json({ ok: false, error: 'Could not save product.', ...extra }, { status: 400 });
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
  const raw = parsed.data as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });

  const row = pickWhitelistedProductRow(raw);
  if (!Object.keys(row).length) return NextResponse.json({ ok: false, error: 'No valid fields.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const attempts: Record<string, unknown>[] = [row];

  /* Match client legacy fallbacks shape */
  if (typeof row.name === 'string' || typeof row.price === 'number') {
    attempts.push({
      ...(typeof row.name === 'string' ? { name: row.name } : {}),
      ...(typeof row.price === 'number' ? { price: row.price } : {}),
      ...(row.market_price != null ? { market_price: row.market_price } : {}),
      ...(row.competitor_name != null ? { competitor_name: row.competitor_name } : {}),
      ...(row.competitor_url != null ? { competitor_url: row.competitor_url } : {}),
      ...(row.category != null ? { category: row.category } : {}),
      ...(row.stock != null ? { stock: row.stock } : {}),
      ...(row.image != null ? { image: row.image } : {}),
      ...(row.description != null ? { description: row.description } : {}),
      ...(row.is_active != null ? { is_active: row.is_active } : {}),
      ...(row.is_cheapest != null ? { is_cheapest: row.is_cheapest } : {}),
    });
  }

  const responseCols = adminProductSelectList(adminImportSourceFieldsEnabled());

  let lastErr: unknown;
  for (const body of attempts) {
    if (!Object.keys(body).length) continue;
    const { data, error } = await admin.from('products').insert(body).select(responseCols).maybeSingle();
    if (!error && data) {
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, product: data });
    }
    lastErr = error;
    const code = (error as { code?: string })?.code;
    if (code && code !== '42703') break;
  }
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[admin-products POST]', lastErr);
  }
  return safeError(lastErr);
}
