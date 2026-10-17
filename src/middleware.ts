import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { getAdminAppBasePath } from '@/lib/adminBasePath';
import { isValidAdminSessionTokenEdge } from '@/lib/adminAuth.edge';

function legacyAdminPaths(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function secretPaths(pathname: string, secretBase: string): boolean {
  return pathname === secretBase
    || pathname === `${secretBase}/`
    || pathname.startsWith(`${secretBase}/`);
}

function rewriteToAdminPath(pathname: string, secretBase: string): string {
  if (pathname === secretBase || pathname === `${secretBase}/`) {
    return '/admin';
  }
  const prefix = `${secretBase}/`;
  if (!pathname.startsWith(prefix)) {
    return '/admin';
  }
  const tail = pathname.slice(prefix.length).replace(/^\/+|\/+$/g, '');
  return tail ? `/admin/${tail}` : '/admin';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const secretBase = getAdminAppBasePath();

  /** API admin guard — auth before Next.js method dispatch to prevent 405 route disclosure. */
  if (pathname.startsWith('/api/admin/')) {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    if (!(await isValidAdminSessionTokenEdge(token))) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.next();
  }

  /** Fast path — everything except `/admin*` + configured secret prefix is unaffected. */
  const hitLegacy = legacyAdminPaths(pathname);
  const hitSecret = secretPaths(pathname, secretBase);

  if (!hitLegacy && !hitSecret) {
    return NextResponse.next();
  }

  /** Never rewrite or expose canonical `/admin*` URLs; scanners get 404. */
  if (hitLegacy) {
    return new NextResponse(null, { status: 404 });
  }

  const internalPath = rewriteToAdminPath(pathname, secretBase);
  const rewritten = request.nextUrl.clone();
  rewritten.pathname = internalPath;

  if (internalPath === '/admin/login') {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    if (await isValidAdminSessionTokenEdge(token)) {
      return NextResponse.redirect(new URL(`${secretBase}/dashboard`, request.url));
    }
    return NextResponse.rewrite(rewritten);
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!(await isValidAdminSessionTokenEdge(token))) {
    return NextResponse.redirect(new URL(`${secretBase}/login`, request.url));
  }

  return NextResponse.rewrite(rewritten);
}

/**
 * Must run middleware for whichever secret prefix `getAdminAppBasePath()` resolves to at runtime.
 * A static matcher cannot list every possible env value — exclude heavy paths (`/api`, `_next`,
 * static favicon) then bail out immediately unless path is `/admin*` or `` `${secretBase}/*` ``.
 */
export const config = {
  matcher: [
    '/api/admin/:path*',
    '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
