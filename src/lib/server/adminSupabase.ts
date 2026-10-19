/* Server-only helper — never import from client bundles. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let singleton: SupabaseClient | null = null;
const ADMIN_FETCH_TIMEOUT_MS = 12_000;

const adminFetch: typeof fetch = async (input, init = {}) => {
  const controller = new AbortController();
  const upstreamSignal = init.signal;
  const abortFromUpstream = () => controller.abort(upstreamSignal?.reason);
  if (upstreamSignal?.aborted) abortFromUpstream();
  else upstreamSignal?.addEventListener('abort', abortFromUpstream, { once: true });
  const timeout = setTimeout(() => controller.abort('ADMIN_SUPABASE_FETCH_TIMEOUT'), ADMIN_FETCH_TIMEOUT_MS);

  try {
    return await fetch(input, { ...init, cache: 'no-store', signal: controller.signal }); // never serve admin/service data from Next's fetch cache
  } finally {
    clearTimeout(timeout);
    upstreamSignal?.removeEventListener('abort', abortFromUpstream);
  }
};

/** Canonical service-role key name; documented alternates checked only if absent. */
export const ADMIN_SUPABASE_SERVICE_ROLE_ENV_PRIMARY = 'SUPABASE_SERVICE_ROLE_KEY';

const SERVICE_ROLE_FALLBACK_ENV_KEYS = [
  ADMIN_SUPABASE_SERVICE_ROLE_ENV_PRIMARY,
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_KEY',
  'SERVICE_ROLE_KEY',
] as const;

const SUPABASE_URL_ENV_KEYS = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'] as const;

let lastLoggedConfigSignature = '';

function logAdminSupabaseIssueOnce(signature: string, message: string) {
  if (signature === lastLoggedConfigSignature) return;
  lastLoggedConfigSignature = signature;
  console.error(`[imzone-admin] ${message}`);
}

/** Non-secret diagnostic flags for authenticated health checks only. */
export type AdminSupabaseHealthFlags = {
  hasSupabaseUrl: boolean;
  hasAnonKey: boolean;
  hasServiceRoleKey: boolean;
  canCreateServiceClient: boolean;
  canQueryProductsCount: boolean;
  errorCode: string | null;
};

function pickTrimmed(raw: string | undefined): string | null {
  const t = typeof raw === 'string' ? raw.trim() : '';
  return t.length ? t : null;
}

function pickResolvedUrl(): { url: string; resolvedFromEnv: string } | null {
  for (const k of SUPABASE_URL_ENV_KEYS) {
    const v = pickTrimmed(process.env[k]);
    if (v) return { url: v, resolvedFromEnv: k };
  }
  return null;
}

function pickResolvedServiceRoleKey(): { key: string; resolvedFromEnv: string } | null {
  for (const k of SERVICE_ROLE_FALLBACK_ENV_KEYS) {
    const v = pickTrimmed(process.env[k]);
    if (v) return { key: v, resolvedFromEnv: k };
  }
  return null;
}

/**
 * Resolved URL + service key for admin APIs. Logs missing canonical names server-side once per process.
 */
export function resolveAdminSupabaseServerConfig(): {
  ok: boolean;
  url: string | null;
  serviceKey: string | null;
  resolvedUrlFrom: string | null;
  resolvedKeyFrom: string | null;
  missingEnvNames: string[];
} {
  const urlPick = pickResolvedUrl();
  const keyPick = pickResolvedServiceRoleKey();

  const missingEnvNames: string[] = [];
  if (!urlPick) missingEnvNames.push('NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL');
  if (!keyPick) missingEnvNames.push(ADMIN_SUPABASE_SERVICE_ROLE_ENV_PRIMARY);

  const ok = Boolean(urlPick?.url && keyPick?.key);

  if (!ok) {
    logAdminSupabaseIssueOnce(
      `missing:${missingEnvNames.join('+')}`,
      `Supabase service client unavailable. Set at least NEXT_PUBLIC_SUPABASE_URL and ${ADMIN_SUPABASE_SERVICE_ROLE_ENV_PRIMARY}. Also accepted: SUPABASE_URL; alternate service keys ${SERVICE_ROLE_FALLBACK_ENV_KEYS.slice(1).join(', ')}. Missing or empty: ${missingEnvNames.join(', ')}`,
    );
  }

  return {
    ok,
    url: urlPick?.url ?? null,
    serviceKey: keyPick?.key ?? null,
    resolvedUrlFrom: urlPick?.resolvedFromEnv ?? null,
    resolvedKeyFrom: keyPick?.resolvedFromEnv ?? null,
    missingEnvNames,
  };
}

/**
 * Inspect env + optional probe (no secrets in return value).
 */
export async function getAdminSupabaseHealthFlags(): Promise<AdminSupabaseHealthFlags> {
  const anon = Boolean(pickTrimmed(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
  const resolved = resolveAdminSupabaseServerConfig();

  let canCreateServiceClient = false;
  let canQueryProductsCount = false;
  let errorCode: string | null = null;

  if (!resolved.ok || !resolved.url || !resolved.serviceKey) {
    errorCode = 'MISSING_SUPABASE_ADMIN_ENV';
    return {
      hasSupabaseUrl: Boolean(resolved.url),
      hasAnonKey: anon,
      hasServiceRoleKey: Boolean(resolved.serviceKey),
      canCreateServiceClient: false,
      canQueryProductsCount: false,
      errorCode,
    };
  }

  try {
    const probe = createClient(resolved.url, resolved.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: adminFetch },
    });
    canCreateServiceClient = true;
    const countRes = await probe.from('products').select('id', { count: 'exact', head: true });
    if (countRes.error) {
      errorCode = 'PRODUCTS_HEAD_QUERY_FAILED';
    } else {
      canQueryProductsCount = typeof countRes.count === 'number';
    }
  } catch {
    canCreateServiceClient = false;
    errorCode = 'SERVICE_CLIENT_CREATE_OR_QUERY_THROW';
  }

  return {
    hasSupabaseUrl: true,
    hasAnonKey: anon,
    hasServiceRoleKey: true,
    canCreateServiceClient,
    canQueryProductsCount,
    errorCode,
  };
}

/**
 * Admin API-only Supabase client with service role — never import from client modules.
 */
export function getAdminServiceSupabase(): SupabaseClient {
  if (singleton) return singleton;

  const resolved = resolveAdminSupabaseServerConfig();
  if (!resolved.ok || !resolved.url || !resolved.serviceKey) {
    throw new Error('ADMIN_SUPABASE_ENV_INCOMPLETE');
  }

  try {
    singleton = createClient(resolved.url, resolved.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: adminFetch },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logAdminSupabaseIssueOnce(`create:${msg}`, `createClient (service role) failed: ${msg}`);
    throw new Error('ADMIN_SUPABASE_CLIENT_CREATE_FAILED');
  }

  return singleton;
}
