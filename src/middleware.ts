import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { getAdminAppBasePath } from '@/lib/adminBasePath';
import { verifyAdminSessionTokenEdge } from '@/lib/adminAuth.edge';
import { lookupActiveStaff, staffMayAccess } from '@/lib/staffAccess';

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
  if (pathname.startsWith('/api/admin/') || pathname === '/api/admin-product-image-upload') {
    const uid = await verifyAdminSessionTokenEdge(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
    const staff = uid ? await lookupActiveStaff(uid) : null;
    if (!staff) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    if (!staffMayAccess(staff, request.method, pathname)) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
    const headers = new Headers(request.headers);
    headers.set('x-hx-staff-id', staff.uid);
    headers.set('x-hx-staff-role', staff.role);
    return NextResponse.next({ request: { headers } });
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

  /** Admin app manifest: public metadata only (relative URLs, no credentials); the browser fetches it without cookies. */
  if (internalPath === '/admin/manifest.webmanifest') {
    return NextResponse.rewrite(rewritten);
  }

  if (internalPath === '/admin/login') {
    const uid = await verifyAdminSessionTokenEdge(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
    if (uid && (await lookupActiveStaff(uid))) {
      return NextResponse.redirect(new URL(`${secretBase}/dashboard`, request.url));
    }
    return NextResponse.rewrite(rewritten);
  }

  const uid = await verifyAdminSessionTokenEdge(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
  if (!uid || !(await lookupActiveStaff(uid))) {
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
    '/api/admin-product-image-upload',
    // Storefront sections and static files never need this middleware (it only guards /admin and the secret
    // prefix), so they are excluded to avoid one middleware invocation per page view / asset request.
    '/((?!api|_next|favicon\.ico|robots\.txt|sitemap\.xml|products|categories|offers|cart|checkout|account|about|contact|terms|privacy-policy|return-policy|order-success|staff-setup|.*\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|txt|xml|js|css|map)$).+)',
  ],
};
