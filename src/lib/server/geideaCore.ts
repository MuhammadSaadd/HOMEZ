/**
 * Geidea Checkout V2 (Egypt) — pure helpers: configuration, signatures and result interpretation.
 * No I/O here so every rule is unit-testable (tests/geidea-payments.test.ts).
 * Docs: https://docs.geidea.net/docs/geidea-checkout-v2
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type GeideaEnvironment = 'test' | 'live';

export type GeideaConfig = {
  environment: GeideaEnvironment;
  publicKey: string;
  apiPassword: string;
  apiBase: string;
  callbackUrl: string;
  /** Who may pay: 'owner' = active owner admin session only (TEST, or LIVE staged test); 'public' = every customer. */
  audience: 'owner' | 'public';
};

/** Egypt host (docs: "Egypt Environment: https://api.merchant.geidea.net/"); TEST vs LIVE is set by the credentials. */
export const GEIDEA_EGYPT_API_BASE = 'https://api.merchant.geidea.net';
export const GEIDEA_EGYPT_HPP_SCRIPT = 'https://www.merchant.geidea.net/hpp/geideaCheckout.min.js';
export const GEIDEA_CURRENCY = 'EGP';
const DEFAULT_CALLBACK_URL = 'https://www.homex-eg.com/api/payments/geidea/callback';
/** Exact value in GEIDEA_LIVE_APPROVED that opens LIVE card payments to every customer. */
export const GEIDEA_LIVE_APPROVAL_VALUE = 'approved-by-owner';
/** Staged step: LIVE credentials (real money) but card payment shown ONLY to an owner admin session. */
export const GEIDEA_LIVE_OWNER_TEST_VALUE = 'owner-test-only';

type Env = Record<string, string | undefined>;

const clean = (v: string | undefined) => (v ?? '').trim();

/**
 * Fail-closed mode resolution.
 * - GEIDEA_MODE unset/anything else → card payments OFF.
 * - GEIDEA_MODE=test → sandbox, TEST credentials only (and only for authorised staff, enforced by callers).
 * - GEIDEA_MODE=live → only with LIVE credentials that are not the TEST credentials, and GEIDEA_LIVE_APPROVED set to
 *   'owner-test-only' (real-money test, owner admin session only) or 'approved-by-owner' (all customers).
 *   Credentials alone never enable LIVE.
 */
export function resolveGeideaConfig(env: Env = process.env): { config: GeideaConfig | null; reason: string } {
  const mode = clean(env.GEIDEA_MODE).toLowerCase();
  const apiBase = (clean(env.GEIDEA_API_BASE) || GEIDEA_EGYPT_API_BASE).replace(/\/+$/, '');
  const callbackUrl = clean(env.GEIDEA_CALLBACK_URL) || DEFAULT_CALLBACK_URL;
  if (!/^https:\/\/[^/]+\.geidea\.net$/i.test(apiBase)) return { config: null, reason: 'API_BASE_INVALID' };
  if (!/^https:\/\//i.test(callbackUrl)) return { config: null, reason: 'CALLBACK_URL_NOT_HTTPS' };

  if (mode === 'test') {
    const publicKey = clean(env.GEIDEA_TEST_PUBLIC_KEY);
    const apiPassword = clean(env.GEIDEA_TEST_API_PASSWORD);
    if (!publicKey || !apiPassword) return { config: null, reason: 'TEST_CREDENTIALS_MISSING' };
    return { config: { environment: 'test', publicKey, apiPassword, apiBase, callbackUrl, audience: 'owner' }, reason: 'OK' };
  }
  if (mode === 'live') {
    const approval = clean(env.GEIDEA_LIVE_APPROVED);
    if (approval !== GEIDEA_LIVE_APPROVAL_VALUE && approval !== GEIDEA_LIVE_OWNER_TEST_VALUE) return { config: null, reason: 'LIVE_NOT_APPROVED' };
    const publicKey = clean(env.GEIDEA_LIVE_PUBLIC_KEY);
    const apiPassword = clean(env.GEIDEA_LIVE_API_PASSWORD);
    if (!publicKey || !apiPassword) return { config: null, reason: 'LIVE_CREDENTIALS_MISSING' };
    if (publicKey === clean(env.GEIDEA_TEST_PUBLIC_KEY) || apiPassword === clean(env.GEIDEA_TEST_API_PASSWORD)) return { config: null, reason: 'LIVE_USES_TEST_CREDENTIALS' };
    const audience = approval === GEIDEA_LIVE_APPROVAL_VALUE ? 'public' : 'owner';
    return { config: { environment: 'live', publicKey, apiPassword, apiBase, callbackUrl, audience }, reason: 'OK' };
  }
  return { config: null, reason: 'OFF' };
}

/** Credentials for an existing attempt's environment (callbacks/lookups for TEST keep working after a switch). */
export function credentialsFor(environment: GeideaEnvironment, env: Env = process.env): GeideaConfig | null {
  const apiBase = (clean(env.GEIDEA_API_BASE) || GEIDEA_EGYPT_API_BASE).replace(/\/+$/, '');
  if (!/^https:\/\/[^/]+\.geidea\.net$/i.test(apiBase)) return null;
  const callbackUrl = clean(env.GEIDEA_CALLBACK_URL) || DEFAULT_CALLBACK_URL;
  const publicKey = clean(environment === 'test' ? env.GEIDEA_TEST_PUBLIC_KEY : env.GEIDEA_LIVE_PUBLIC_KEY);
  const apiPassword = clean(environment === 'test' ? env.GEIDEA_TEST_API_PASSWORD : env.GEIDEA_LIVE_API_PASSWORD);
  if (!publicKey || !apiPassword) return null;
  return { environment, publicKey, apiPassword, apiBase, callbackUrl, audience: 'owner' };
}

export function basicAuthHeader(cfg: Pick<GeideaConfig, 'publicKey' | 'apiPassword'>): string {
  return `Basic ${Buffer.from(`${cfg.publicKey}:${cfg.apiPassword}`, 'utf8').toString('base64')}`;
}

/** Whole piastres → "1234.50" (exact; no float rounding). */
export function formatAmount(piastres: number): string {
  if (!Number.isSafeInteger(piastres) || piastres <= 0) throw new Error('AMOUNT_INVALID');
  return `${Math.floor(piastres / 100)}.${String(piastres % 100).padStart(2, '0')}`;
}

/** Gateway amount (number or string, EGP) → whole piastres, or null when not a clean 2-decimal amount. */
export function amountToPiastres(value: unknown): number | null {
  const s = typeof value === 'number' ? (Number.isFinite(value) ? value.toFixed(2) : '') : typeof value === 'string' ? value.trim() : '';
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** Docs' PHP sample timestamp format "Y/m/d H:i:s" (UTC here; the same string is signed and sent). */
export function geideaTimestamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}/${p(date.getUTCMonth() + 1)}/${p(date.getUTCDate())} ${p(date.getUTCHours())}:${p(date.getUTCMinutes())}:${p(date.getUTCSeconds())}`;
}

function hmacBase64(data: string, key: string): string {
  return createHmac('sha256', key).update(data, 'utf8').digest('base64');
}

/** Session signature: HMAC-SHA256(apiPassword, publicKey + amount(2dp) + currency + merchantReferenceId + timestamp), Base64. */
export function sessionSignature(publicKey: string, apiPassword: string, amountPiastres: number, currency: string,
  merchantReferenceId: string, timestamp: string): string {
  return hmacBase64(`${publicKey}${formatAmount(amountPiastres)}${currency}${merchantReferenceId}${timestamp}`, apiPassword);
}

/** Callback signature: HMAC-SHA256(apiPassword, publicKey + amount + currency + orderId + status + merchantReferenceId + timestamp). */
export function callbackSignature(publicKey: string, apiPassword: string, f: {
  amount: string; currency: string; orderId: string; status: string; merchantReferenceId: string; timestamp: string;
}): string {
  return hmacBase64(`${publicKey}${f.amount}${f.currency}${f.orderId}${f.status}${f.merchantReferenceId}${f.timestamp}`, apiPassword);
}

export function safeEqualString(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

function pick(objects: Record<string, unknown>[], ...keys: string[]): string {
  for (const o of objects) {
    for (const k of keys) {
      const v = str(o[k]);
      if (v) return v;
    }
  }
  return '';
}

export type CallbackFields = {
  merchantReferenceId: string;
  orderId: string;
  status: string;
  amount: string;
  currency: string;
  timestamp: string;
  signature: string;
};

/**
 * Extracts identifiers from a callback body. Geidea does not publish the callback JSON schema, so both a nested
 * `order` object and top-level fields are accepted. These values only identify the attempt — payment state is
 * always re-read server-to-server before anything changes.
 */
export function extractCallbackFields(body: unknown): CallbackFields | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const top = body as Record<string, unknown>;
  const order = top.order && typeof top.order === 'object' && !Array.isArray(top.order) ? (top.order as Record<string, unknown>) : {};
  const scopes = [order, top];
  const merchantReferenceId = pick(scopes, 'merchantReferenceId', 'MerchantReferenceId', 'merchantReference');
  if (!merchantReferenceId) return null;
  return {
    merchantReferenceId,
    orderId: pick(scopes, 'orderId', 'OrderId', 'id'),
    status: pick(scopes, 'status', 'Status'),
    amount: pick(scopes, 'amount', 'Amount', 'totalAmount'),
    currency: pick(scopes, 'currency', 'Currency'),
    timestamp: pick([top, order], 'timeStamp', 'timestamp', 'Timestamp'),
    signature: pick([top, order], 'signature', 'Signature'),
  };
}

/** Best-effort callback signature check (formula from docs; amount tried as sent and as 2dp). */
export function verifyCallbackSignature(cfg: Pick<GeideaConfig, 'publicKey' | 'apiPassword'>, f: CallbackFields): boolean {
  if (!f.signature || !f.timestamp) return false;
  const piastres = amountToPiastres(f.amount);
  const amounts = [f.amount, piastres != null && piastres > 0 ? formatAmount(piastres) : ''];
  for (const amount of amounts) {
    if (!amount) continue;
    const expected = callbackSignature(cfg.publicKey, cfg.apiPassword, { ...f, amount });
    if (safeEqualString(expected, f.signature)) return true;
  }
  return false;
}

/** Merchant reference: our order reference + attempt number, e.g. HX-1A2B3C4D5E-2. */
export function merchantReferenceFor(orderReference: string, attemptNumber: number): string {
  const base = orderReference.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || 'HX';
  return `${base}-${Math.max(1, Math.floor(attemptNumber))}`;
}

export type LookupOutcome = {
  outcome: 'paid' | 'failed' | 'cancelled' | 'pending' | 'not_found' | 'mismatch';
  gatewayOrderId?: string;
  gatewayStatus?: string;
  gatewayDetailedStatus?: string;
  amountPiastres?: number;
  currency?: string;
  responseCode?: string;
  detailedResponseCode?: string;
  reason?: string;
};

/**
 * Interprets GET /pgw/api/v1/direct/order?MerchantReferenceId=… for one attempt.
 * Paid only when status "Success" + detailedStatus "Paid", the merchant reference, amount (piastres), EGP and the
 * environment (isTest) all match. A reference can hold several gateway orders; any verified paid one wins.
 */
export function interpretOrderLookup(body: unknown, expected: {
  merchantReferenceId: string; amountPiastres: number; environment: GeideaEnvironment; publicKey?: string;
}): LookupOutcome {
  const root = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const orders = Array.isArray(root.orders) ? (root.orders as unknown[]) : root.order && typeof root.order === 'object' ? [root.order] : [];
  const mine = orders.filter((o): o is Record<string, unknown> => !!o && typeof o === 'object'
    && str((o as Record<string, unknown>).merchantReferenceId) === expected.merchantReferenceId);
  if (!mine.length) return { outcome: 'not_found' };

  const summarize = (o: Record<string, unknown>) => ({
    gatewayOrderId: str(o.orderId),
    gatewayStatus: str(o.status),
    gatewayDetailedStatus: str(o.detailedStatus),
    amountPiastres: amountToPiastres(o.amount) ?? undefined,
    currency: str(o.currency).toUpperCase(),
  });

  const paid = mine.filter((o) => str(o.status).toLowerCase() === 'success' && str(o.detailedStatus).toLowerCase() === 'paid');
  let firstMismatch: LookupOutcome | null = null;
  for (const o of paid) {
    const s = summarize(o);
    const isTest = typeof o.isTest === 'boolean' ? o.isTest : null;
    const envOk = isTest === null || isTest === (expected.environment === 'test');
    const keyOk = !expected.publicKey || !str(o.merchantPublicKey) || str(o.merchantPublicKey) === expected.publicKey;
    if (s.amountPiastres === expected.amountPiastres && s.currency === GEIDEA_CURRENCY && envOk && keyOk) {
      return { outcome: 'paid', ...s };
    }
    firstMismatch ??= { outcome: 'mismatch', ...s, reason: !envOk ? 'ENVIRONMENT' : !keyOk ? 'MERCHANT' : s.currency !== GEIDEA_CURRENCY ? 'CURRENCY' : 'AMOUNT' };
  }
  if (firstMismatch) return firstMismatch;

  const latest = mine[mine.length - 1];
  const s = summarize(latest);
  const status = (s.gatewayStatus ?? '').toLowerCase();
  const detailed = (s.gatewayDetailedStatus ?? '').toLowerCase();
  if (detailed.includes('cancel')) return { outcome: 'cancelled', ...s };
  if (status === 'failed' || detailed.includes('failed') || detailed.includes('declined') || detailed.includes('expired')) {
    return { outcome: 'failed', ...s };
  }
  return { outcome: 'pending', ...s };
}

/** Stateless per-order access token for the customer's status/retry calls (HMAC of the order id). */
export function orderPaymentToken(orderId: string, secret: string): string {
  return createHmac('sha256', `geidea-order-access:${secret}`).update(orderId, 'utf8').digest('base64url');
}
