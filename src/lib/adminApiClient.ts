'use client';

import { IMZONE_ADMIN_CSRF_HEADER } from '@/lib/adminCsrfShared';

let cachedCsrf: string | null = null;

export function invalidateAdminCsrfCache() {
  cachedCsrf = null;
}

async function fetchFreshCsrfToken(): Promise<string> {
  const r = await fetch('/api/admin/csrf', { method: 'GET', credentials: 'include', cache: 'no-store' });
  const json = await r.json().catch(() => ({})) as { token?: unknown };
  if (!r.ok || typeof json.token !== 'string' || !json.token.length) {
    throw new Error('Admin session expired. Please sign in again.');
  }
  cachedCsrf = json.token;
  return json.token;
}

function needsCsrf(method: string): boolean {
  const m = method.toUpperCase();
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m);
}

async function attachCsrf(headers: Headers, method: string) {
  if (!needsCsrf(method)) return;
  const tok = cachedCsrf ?? await fetchFreshCsrfToken();
  headers.set(IMZONE_ADMIN_CSRF_HEADER, tok);
}

/**
 * Credentialed admin fetch — attaches CSRF for mutating verbs.
 */
export async function adminFetch(url: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers ?? {});
  await attachCsrf(headers, method);
  let res = await fetch(url, { ...init, headers, credentials: 'include', cache: 'no-store' });

  if (res.status === 403 && needsCsrf(method)) {
    cachedCsrf = null;
    await attachCsrf(headers, method);
    res = await fetch(url, { ...init, headers, credentials: 'include', cache: 'no-store' });
  }
  return res;
}

/**
 * Authenticated admin API JSON — session cookie + CSRF on writes.
 */
export async function adminApiJson<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await adminFetch(url, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('Invalid server response.');
  }

  if (res.status === 403) {
    throw new Error('You do not have permission to do this. Ask the owner.');
  }
  if (!res.ok) {
    const msg = typeof data === 'object' && data && 'error' in data && typeof (data as { error?: string }).error === 'string'
      ? (data as { error: string }).error
      : 'Request failed.';
    throw new Error(msg);
  }
  return data as T;
}
