import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { planEdits, sanitizeEdits, MAX_EDITS } from '@/lib/offersPricing';
import { applyPlan, loadPricingRows } from '@/lib/server/offersPricingStore';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** Owner-only (middleware gives moderators no access to this segment; re-checked here). */
function ownerOnly(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  if (request.headers.get('x-hx-staff-role') !== 'owner') return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  return null;
}

export async function GET(request: NextRequest) {
  const deny = ownerOnly(request);
  if (deny) return deny;
  try {
    const rows = await loadPricingRows(getAdminServiceSupabase());
    return NextResponse.json({ ok: true, rows }, { headers: NO_STORE });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Could not load.' }, { status: 400 });
  }
}

/** POST {action:'preview'|'apply', edits, source?, confirm?}. Apply writes only rows without errors and reports each row. */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const deny = ownerOnly(request);
  if (deny) return deny;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const parsed = await parseJsonBody(request, 1_500_000);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const edits = sanitizeEdits(body.edits);
  if (!edits) return NextResponse.json({ ok: false, error: `Send 1 to ${MAX_EDITS} valid product rows.` }, { status: 400 });
  const admin = getAdminServiceSupabase();
  try {
    const rows = await loadPricingRows(admin);
    const plan = planEdits(rows, edits);
    if (body.action === 'preview') return NextResponse.json({ ok: true, plan }, { headers: NO_STORE });
    if (body.action !== 'apply') return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
    if (body.confirm !== true) return NextResponse.json({ ok: false, error: 'Review and confirm the changes first.' }, { status: 400 });
    const results = await applyPlan(admin, plan, rows, uid, body.source === 'excel' ? 'excel' : 'editor');
    return NextResponse.json({ ok: true, results, applied: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length }, { headers: NO_STORE });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Failed.' }, { status: 400 });
  }
}
