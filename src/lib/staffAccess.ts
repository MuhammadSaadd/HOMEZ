/**
 * Staff identity + capability rules. Fetch-only (no Node APIs) so it runs in middleware and route handlers.
 * Authorization data lives in public.staff_profiles / staff_permissions (never in user-editable metadata).
 */
export type StaffContext = { uid: string; role: 'owner' | 'employee'; caps: string[] };

type StaffRow = { role: string; is_active: boolean; staff_permissions?: { capability: string }[] };

function supabaseEnv(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && key ? { url, key } : null;
}

const cache = new Map<string, { at: number; value: StaffContext | null }>();
const CACHE_MS = 10_000;

/** Active staff member for a Supabase Auth user id, or null (fails closed on any error). */
export async function lookupActiveStaff(uid: string): Promise<StaffContext | null> {
  const hit = cache.get(uid);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const env = supabaseEnv();
  if (!env) return null;
  let value: StaffContext | null = null;
  try {
    const res = await fetch(
      `${env.url}/rest/v1/staff_profiles?user_id=eq.${encodeURIComponent(uid)}&select=role,is_active,staff_permissions(capability)`,
      { headers: { apikey: env.key, Authorization: `Bearer ${env.key}` }, cache: 'no-store' },
    );
    if (res.ok) {
      const rows = (await res.json()) as StaffRow[];
      const r = rows[0];
      if (r && r.is_active && (r.role === 'owner' || r.role === 'employee')) {
        value = { uid, role: r.role, caps: (r.staff_permissions ?? []).map((p) => p.capability) };
      }
    }
  } catch {
    value = null;
  }
  if (value || !cache.has(uid)) cache.set(uid, { at: Date.now(), value });
  if (cache.size > 200) cache.clear();
  return value;
}

export function invalidateStaffCache(uid: string) {
  cache.delete(uid);
}

const READ_CAP_BY_SEGMENT: Record<string, string[]> = {
  snapshot: ['catalog.read', 'orders.read'],
  catalog: ['catalog.read'],
  products: ['catalog.read'],
  categories: ['catalog.read'],
  bundles: ['catalog.read'],
  homepage: ['catalog.read'],
  'product-reviews': ['catalog.read'],
  orders: ['orders.read'],
  analytics: ['orders.read'],
  csrf: [],
};

/**
 * Decide whether `staff` may perform method+path. Owners may do everything.
 * Employees (moderators) may only read what their capabilities cover, and POST stock adjustments.
 * Everything else (price/product edits, deletes, order status, settings, uploads) is owner-only.
 */
export function staffMayAccess(staff: StaffContext, method: string, pathname: string): boolean {
  if (staff.role === 'owner') return true;
  const seg = pathname.replace(/^\/api\/admin\/?/, '').split('/')[0] ?? '';
  const m = method.toUpperCase();
  if (m === 'POST' && pathname === '/api/admin/account/password') return true; // own password only (route re-verifies current password)
  if (m === 'POST' && pathname === '/api/admin/inventory/adjust') return staff.caps.includes('inventory.adjust');
  if (m !== 'GET' && m !== 'HEAD') return false;
  if (seg === 'health') return false;
  const need = READ_CAP_BY_SEGMENT[seg];
  if (!need) return false;
  return need.every((c) => staff.caps.includes(c));
}
