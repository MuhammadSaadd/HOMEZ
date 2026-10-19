import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { parseJsonBody, sanitizeApiError } from '@/lib/server/httpJson';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';

const SUBJECT_VALUES = new Set(['order', 'product', 'warranty', 'delivery', 'other']);

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_CONTACT_FORM_ENABLED !== 'true') {
    return NextResponse.json({ ok: false, error: 'Messaging is not available yet.' }, { status: 503 });
  }
  const guard = guardRateLimitedApi(request, {
    routeName: 'store/contact',
    keyPrefix: 'contact',
    maxPerWindow: 3,
    windowMs: 60 * 60 * 1000,
    message: 'Too many messages. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const parsed = await parseJsonBody(request, 32 * 1024);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const nameTrim = clampText(String(body.name ?? ''), 160);
  const phoneDigits = normalizePhoneDigits(String(body.phone ?? ''));
  const emailTrim = clampText(String(body.email ?? ''), 140);
  const subjectTrim = String(body.subject ?? '').trim();
  const msgTrim = clampText(String(body.message ?? ''), 4000);

  if (!nameTrim || !SUBJECT_VALUES.has(subjectTrim) || !msgTrim) {
    return NextResponse.json({ ok: false, error: 'Please complete all required fields.' }, { status: 400 });
  }
  if (!isValidEgyptianPhoneLoose(phoneDigits)) {
    return NextResponse.json({ ok: false, error: 'Enter a valid Egyptian phone number.' }, { status: 400 });
  }

  try {
    const admin = getAdminServiceSupabase();
    const { error } = await admin.from('contact_messages').insert({
      name: nameTrim,
      phone: phoneDigits,
      email: emailTrim || null,
      subject: subjectTrim,
      message: msgTrim,
      status: 'new',
    });
    if (error) return NextResponse.json({ ok: false, error: 'Could not submit your message.' }, { status: 503 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return sanitizeApiError('store/contact', e);
  }
}
