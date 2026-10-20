import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { UUID_RE } from '@/lib/adminSessionTokenShared';

/** Lets a signed-in staff member change their OWN password (current password required). */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const guard = guardRateLimitedApi(request, { routeName: 'admin/password', keyPrefix: 'admin-pw', maxPerWindow: 5, windowMs: 15 * 60 * 1000, message: 'Too many attempts. Try again later.' });
  if (!guard.allowed) return guard.response;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const parsed = await parseJsonBody(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;
  const b = parsed.data as { current?: unknown; next?: unknown } | null;
  const current = typeof b?.current === 'string' ? b.current : '';
  const next = typeof b?.next === 'string' ? b.next : '';
  if (!current || next.length < 12 || next.length > 128 || next === current) {
    return NextResponse.json({ ok: false, error: 'New password must be 12–128 characters and different from the current one.' }, { status: 400 });
  }
  try {
    const admin = getAdminServiceSupabase();
    const { data: user } = await admin.auth.admin.getUserById(uid);
    const email = user?.user?.email;
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    if (!email || !url || !anon) return NextResponse.json({ ok: false, error: 'Could not change password.' }, { status: 400 });
    const check = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: current }), cache: 'no-store',
    });
    if (!check.ok) return NextResponse.json({ ok: false, error: 'Current password is incorrect.' }, { status: 400 });
    const { error } = await admin.auth.admin.updateUserById(uid, { password: next });
    if (error) return NextResponse.json({ ok: false, error: 'Could not change password.' }, { status: 400 });
    await admin.from('admin_audit_log').insert({ actor: uid, action: 'staff.password_change', record_table: 'staff_profiles', record_id: uid, detail: {} });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not change password.' }, { status: 500 });
  }
}
