import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

type Bucket = { count: number; windowStart: number };
type Decision = { allowed: true } | { allowed: false; response: NextResponse };

const buckets = new Map<string, Bucket>();

const BLOCKED_UA_PATTERNS = [
  /\bcurl\b/i,
  /\bwget\b/i,
  /python-requests/i,
  /\bhttpclient\b/i,
];

export function ipFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  if (first) return first.slice(0, 128);
  const real = headers.get('x-real-ip');
  if (real) return real.trim().slice(0, 128);
  return 'unknown';
}

function logSecurityEvent(event: string, details: Record<string, unknown>) {
  console.warn(`[imzone-security] ${event}`, details);
}

function prune(key: string, windowMs: number, now: number) {
  const entry = buckets.get(key);
  if (!entry) return;
  if (now - entry.windowStart > windowMs) buckets.delete(key);
}

export function rateLimitAllow(keyPrefix: string, ip: string, maxPerWindow: number, windowMs: number): boolean {
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  prune(key, windowMs, now);
  let entry = buckets.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    entry = { count: 0, windowStart: now };
    buckets.set(key, entry);
  }
  entry.count += 1;
  const allowed = entry.count <= maxPerWindow;
  if (!allowed) logSecurityEvent('rate_limit_hit', { keyPrefix, ip, maxPerWindow, windowMs });
  return allowed;
}

export function isBlockedAutomationUserAgent(userAgent: string | null): boolean {
  const ua = (userAgent ?? '').trim();
  if (!ua) return true;
  return BLOCKED_UA_PATTERNS.some((pattern) => pattern.test(ua));
}

export function requireHumanLikeClient(request: NextRequest, routeName: string): NextResponse | null {
  const ua = request.headers.get('user-agent');
  if (!isBlockedAutomationUserAgent(ua)) return null;
  logSecurityEvent('blocked_automation_client', {
    routeName,
    ip: ipFromHeaders(request.headers),
    userAgent: ua ? ua.slice(0, 160) : 'empty',
  });
  return NextResponse.json({ ok: false, error: 'Request blocked.' }, { status: 403 });
}

export function guardRateLimitedApi(
  request: NextRequest,
  options: {
    routeName: string;
    keyPrefix: string;
    maxPerWindow: number;
    windowMs: number;
    message?: string;
    blockAutomation?: boolean;
  },
): Decision {
  if (options.blockAutomation !== false) {
    const blocked = requireHumanLikeClient(request, options.routeName);
    if (blocked) return { allowed: false, response: blocked };
  }

  const ip = ipFromHeaders(request.headers);
  if (!rateLimitAllow(options.keyPrefix, ip, options.maxPerWindow, options.windowMs)) {
    return {
      allowed: false,
      response: NextResponse.json(
        { ok: false, error: options.message ?? 'Too many requests. Try again later.' },
        { status: 429 },
      ),
    };
  }

  return { allowed: true };
}

export function logSuspiciousApiUsage(routeName: string, request: NextRequest, reason: string, extra?: Record<string, unknown>) {
  logSecurityEvent('suspicious_api_usage', {
    routeName,
    reason,
    ip: ipFromHeaders(request.headers),
    userAgent: request.headers.get('user-agent')?.slice(0, 160) ?? 'empty',
    ...extra,
  });
}
