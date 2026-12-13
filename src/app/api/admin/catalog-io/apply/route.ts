import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';
import { loadCatalogForIo, planFingerprint, planFor, readCsvBody } from '@/lib/server/catalogIo';

export const dynamic = 'force-dynamic';
const BODY_MAX = 3 * 1024 * 1024;

/**
 * Owner-only: apply a previewed CSV. The plan is recomputed from the live catalogue and must match the fingerprint
 * the owner confirmed; the database function applies every row in one transaction.
 */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const actor = request.headers.get('x-hx-staff-id');
  if (!actor || !UUID_RE.test(actor) || request.headers.get('x-hx-staff-role') !== 'owner') {
    return NextResponse.json({ ok: false, error: 'Only the owner can import products.' }, { status: 403 });
  }
  const parsed = await parseJsonBody(request, BODY_MAX);
  if (!parsed.ok) return parsed.response;
  const body = readCsvBody(parsed.data);
  if ('error' in body) return NextResponse.json({ ok: false, error: body.error }, { status: 400 });
  const d = parsed.data as { fingerprint?: unknown; confirm?: unknown };
  if (d.confirm !== true || typeof d.fingerprint !== 'string') {
    return NextResponse.json({ ok: false, error: 'Confirm the preview before importing.' }, { status: 400 });
  }
  try {
    const admin = getAdminServiceSupabase();
    const catalog = await loadCatalogForIo(admin);
    const plan = planFor(body.csv, catalog);
    if (plan.headerErrors.length || plan.summary.error) {
      return NextResponse.json({ ok: false, error: 'The file has errors. Run the preview again.' }, { status: 400 });
    }
    if (planFingerprint(plan, catalog.products, catalog.variants) !== d.fingerprint) {
      return NextResponse.json({ ok: false, error: 'Products changed since the preview. Run the preview again.' }, { status: 409 });
    }
    if (!plan.ops.length) return NextResponse.json({ ok: true, result: { inserted: 0, updated: 0, stock_changes: 0 } });
    const { data, error } = await admin.rpc('apply_catalog_import', { p_ops: plan.ops, p_actor: actor, p_file: body.filename });
    if (error) {
      const msg = String(error.message ?? '');
      const reason = /products_sku_key|duplicate key/.test(msg)
        ? 'A SKU in the file is already used by another product. Nothing was changed.'
        : /products_compare_at_valid/.test(msg)
          ? 'A compare-at price is not above its selling price. Nothing was changed.'
          : /VARIANT_REQUIRED/.test(msg)
            ? 'A product sold in colors got a product-level stock change; set stock on its color rows. Nothing was changed.'
            : /COLOR_NOT_FOUND|PARENT_NOT_FOUND/.test(msg)
              ? 'A color or its product no longer exists. Run the preview again. Nothing was changed.'
              : 'Import failed; nothing was changed.';
      return NextResponse.json({ ok: false, error: reason }, { status: 400 });
    }
    revalidateStorefrontCatalog();
    return NextResponse.json({ ok: true, result: data });
  } catch {
    return NextResponse.json({ ok: false, error: 'Import failed; nothing was changed.' }, { status: 500 });
  }
}
