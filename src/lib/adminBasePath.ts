/**
 * Public URL prefix for the admin UI (middleware rewrites internally to `/admin/*`).
 *
 * Prefer the same string in production for:
 * - ADMIN_BASE_PATH or ADMIN_SECRET_PATH (edge/server)
 * - NEXT_PUBLIC_ADMIN_BASE_PATH or NEXT_PUBLIC_ADMIN_SECRET_PATH (browser links)
 *
 * If only server env is set, middleware still resolves; client links need *_PUBLIC_* for custom paths.
 */

export const DEFAULT_ADMIN_APP_BASE_PATH = '/control-room-k9xq2jw7nf';

function trimBase(raw: string): string {
  const t = raw.trim();
  const withSlash = t.startsWith('/') ? t : `/${t}`;
  return withSlash.replace(/\/+$/, '') || DEFAULT_ADMIN_APP_BASE_PATH;
}

function isMirrorOfPublicAdminPath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/');
}

function normalizeSecretCandidate(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  const v = trimBase(raw);
  if (isMirrorOfPublicAdminPath(v)) return null;
  return v;
}

function pickResolvedBase(candidates: (string | undefined)[]): string {
  for (const c of candidates) {
    const n = normalizeSecretCandidate(c);
    if (n) return n;
  }
  return DEFAULT_ADMIN_APP_BASE_PATH;
}

/** Server + Edge middleware: reads server + public env (Vercel injects ADMIN_* into Edge when configured). */
export function getAdminAppBasePath(): string {
  return pickResolvedBase([
    process.env.ADMIN_BASE_PATH,
    process.env.ADMIN_SECRET_PATH,
    process.env.NEXT_PUBLIC_ADMIN_BASE_PATH,
    process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH,
  ]);
}

/**
 * Client + SSR components: prefers NEXT_PUBLIC_* (inlined in browser bundles), then ADMIN_* on server only.
 */
export function getPublicAdminBasePath(): string {
  const fromPublic = pickResolvedBase([
    process.env.NEXT_PUBLIC_ADMIN_BASE_PATH,
    process.env.NEXT_PUBLIC_ADMIN_SECRET_PATH,
  ]);

  if (fromPublic !== DEFAULT_ADMIN_APP_BASE_PATH) return fromPublic;

  if (typeof window === 'undefined') {
    const fromServerOnly = pickResolvedBase([process.env.ADMIN_BASE_PATH, process.env.ADMIN_SECRET_PATH]);
    if (fromServerOnly !== DEFAULT_ADMIN_APP_BASE_PATH) return fromServerOnly;
  }

  if (typeof window !== 'undefined') {
    const m = /^(\/[^/]+)/.exec(window.location.pathname ?? '');
    if (m && m[1].startsWith('/control-room')) return trimBase(m[1]);
  }

  return DEFAULT_ADMIN_APP_BASE_PATH;
}

export function adminLoginPublicPath(): string {
  return `${getPublicAdminBasePath()}/login`;
}

export function adminDashboardPublicPath(): string {
  return `${getPublicAdminBasePath()}/dashboard`;
}
