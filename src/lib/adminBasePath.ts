/**
 * Public URL prefix for the admin UI (middleware rewrites internally to `/admin/*`).
 *
 * Prefer the same string in production for:
 * - ADMIN_BASE_PATH or ADMIN_SECRET_PATH (edge/server)
 * Browser code derives the base from the current URL (no NEXT_PUBLIC_* copy, so the path is not shipped in JS).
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

/** Server + Edge middleware: server-only env (ADMIN_BASE_PATH / ADMIN_SECRET_PATH). */
export function getAdminAppBasePath(): string {
  return pickResolvedBase([process.env.ADMIN_BASE_PATH, process.env.ADMIN_SECRET_PATH]);
}

/**
 * Client + SSR components. The admin UI is only ever served under its secret base path, so in the browser the base is
 * read from the current URL instead of a NEXT_PUBLIC_* variable (which would be inlined into public JS chunks and
 * reveal the path). During SSR the server-only ADMIN_* variables are used.
 */
export function getPublicAdminBasePath(): string {
  if (typeof window !== 'undefined') {
    const m = /^(\/[^/]+)/.exec(window.location.pathname ?? '');
    if (m && !isMirrorOfPublicAdminPath(m[1])) return trimBase(m[1]);
    return DEFAULT_ADMIN_APP_BASE_PATH;
  }
  return pickResolvedBase([process.env.ADMIN_BASE_PATH, process.env.ADMIN_SECRET_PATH]);
}

export function adminLoginPublicPath(): string {
  return `${getPublicAdminBasePath()}/login`;
}

export function adminDashboardPublicPath(): string {
  return `${getPublicAdminBasePath()}/dashboard`;
}
