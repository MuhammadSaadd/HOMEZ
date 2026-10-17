const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

/** After each failed attempt within the window, respond is delayed (ms) to slow brute force. */
function failureDelayMs(failsInWindow: number): number {
  if (failsInWindow <= 1) return 0;
  const cap = 8000;
  const base = 200;
  const exp = Math.min(cap, base * 2 ** Math.min(6, failsInWindow - 2));
  return exp;
}

type Entry = { fails: number; windowStart: number };

const buckets = new Map<string, Entry>();

function pruneStale(ip: string, now: number) {
  const e = buckets.get(ip);
  if (!e) return;
  if (now - e.windowStart > WINDOW_MS) buckets.delete(ip);
}

/** Best-effort client IP from edge headers (Vercel / proxies). */
export function getLoginClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  const fromForwarded = forwarded?.split(',')[0]?.trim();
  if (fromForwarded) return fromForwarded.slice(0, 128);
  const real = headers.get('x-real-ip');
  if (real) return real.trim().slice(0, 128);
  return 'unknown';
}

export function isAdminLoginLocked(ip: string): boolean {
  const now = Date.now();
  pruneStale(ip, now);
  const e = buckets.get(ip);
  if (!e || now - e.windowStart > WINDOW_MS) return false;
  return e.fails >= MAX_FAILS;
}

export function registerAdminLoginFailure(ip: string): number {
  const now = Date.now();
  pruneStale(ip, now);
  const e = buckets.get(ip);
  if (!e || now - e.windowStart > WINDOW_MS) {
    buckets.set(ip, { fails: 1, windowStart: now });
    console.warn('[imzone-security] admin_login_failure', { ip, fails: 1 });
    return 1;
  }
  e.fails += 1;
  console.warn('[imzone-security] admin_login_failure', { ip, fails: e.fails });
  return e.fails;
}

export function clearAdminLoginFailures(ip: string) {
  buckets.delete(ip);
}

export async function delayForFailedAdminLogin(ip: string): Promise<void> {
  pruneStale(ip, Date.now());
  const e = buckets.get(ip);
  const fails = e?.fails ?? 0;
  const ms = failureDelayMs(fails);
  if (ms > 0) {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}
