import { NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { readAdminSessionUid } from '@/lib/adminAuth';
import { lookupActiveStaff } from '@/lib/staffAccess';

export async function GET(request: Request) {
  const cookieHeader = request.headers.get('cookie') ?? '';
  const token = cookieHeader
    .split(';')
    .map((chunk) => chunk.trim())
    .find((chunk) => chunk.startsWith(`${ADMIN_SESSION_COOKIE}=`))
    ?.slice(`${ADMIN_SESSION_COOKIE}=`.length);

  const uid = readAdminSessionUid(token);
  const staff = uid ? await lookupActiveStaff(uid) : null;
  if (!staff) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ ok: true, role: staff.role, caps: staff.caps });
}
