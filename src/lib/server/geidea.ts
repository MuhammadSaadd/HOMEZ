/* Server-only: Geidea Checkout V2 sessions, verification and reconciliation. Never import from client code. */
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { readAdminCookieToken } from '@/lib/server/adminGuard';
import { readAdminSessionUid } from '@/lib/adminAuth';
import { lookupActiveStaff } from '@/lib/staffAccess';
import {
  basicAuthHeader,
  credentialsFor,
  formatAmount,
  geideaTimestamp,
  GEIDEA_CURRENCY,
  GEIDEA_EGYPT_HPP_SCRIPT,
  interpretOrderLookup,
  merchantReferenceFor,
  orderPaymentToken,
  resolveGeideaConfig,
  safeEqualString,
  sessionSignature,
  type GeideaConfig,
  type GeideaEnvironment,
  type LookupOutcome,
} from '@/lib/server/geideaCore';

const GEIDEA_TIMEOUT_MS = 12_000;
/** Customer may retry a failed/cancelled card payment on the same order for this long before stock is released. */
const RETRY_WINDOW_MS = 30 * 60_000;
/** Grace after a session's expiry before an unconfirmed attempt is treated as expired (3-D Secure can lag). */
const EXPIRY_GRACE_MS = 5 * 60_000;
/** Minimum gap between gateway lookups for the same attempt (bounds function + API usage). */
const LOOKUP_THROTTLE_MS = 4_000;

export type CardStage = 'test' | 'live_owner_test' | 'live';
export type CardAvailability = { available: boolean; environment: GeideaEnvironment | null; stage: CardStage | null; reason: string };

/**
 * Whether this request may pay by card. TEST (sandbox) and the staged LIVE owner test are restricted to an active
 * owner admin session (server-side check of the signed admin cookie + staff_profiles). Public LIVE needs
 * GEIDEA_LIVE_APPROVED=approved-by-owner.
 */
export async function cardAvailabilityFor(request: NextRequest | Request): Promise<CardAvailability> {
  const off = (reason: string): CardAvailability => ({ available: false, environment: null, stage: null, reason });
  if (process.env.NEXT_PUBLIC_ORDERING_ENABLED !== 'true') return off('ORDERING_CLOSED');
  const { config, reason } = resolveGeideaConfig();
  if (!config) return off(reason);
  if (config.audience === 'owner') {
    const uid = readAdminSessionUid(readAdminCookieToken(request));
    const staff = uid ? await lookupActiveStaff(uid) : null;
    if (!staff || staff.role !== 'owner') return off(config.environment === 'test' ? 'SANDBOX_OWNER_ONLY' : 'LIVE_OWNER_TEST_ONLY');
  }
  const stage: CardStage = config.environment === 'test' ? 'test' : config.audience === 'owner' ? 'live_owner_test' : 'live';
  return { available: true, environment: config.environment, stage, reason: 'OK' };
}

function tokenSecret(): string {
  const s = (process.env.GEIDEA_ORDER_TOKEN_SECRET || process.env.ADMIN_SESSION_SECRET || '').trim();
  if (s.length < 16) throw new Error('TOKEN_SECRET_MISSING');
  return s;
}

export function paymentTokenFor(orderId: string): string {
  return orderPaymentToken(orderId, tokenSecret());
}

export function isValidPaymentToken(orderId: string, token: unknown): boolean {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return false;
  try {
    return safeEqualString(paymentTokenFor(orderId), token);
  } catch {
    return false;
  }
}

async function geideaFetch(cfg: GeideaConfig, path: string, init: { method: 'GET' | 'POST'; body?: unknown }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEIDEA_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.apiBase}${path}`, {
      method: init.method,
      headers: {
        Authorization: basicAuthHeader(cfg),
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

type OrderRow = {
  id: string;
  reference: string | null;
  status: string;
  payment_method: string | null;
  payment_status: string | null;
  payment_environment: GeideaEnvironment | null;
  is_test: boolean | null;
  total_piastres: number | null;
  shipping_piastres: number | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  created_at: string;
};

type AttemptRow = {
  id: string;
  order_id: string;
  environment: GeideaEnvironment;
  merchant_reference: string;
  amount_piastres: number;
  status: string;
  session_id: string | null;
  session_expires_at: string | null;
  last_checked_at: string | null;
  created_at: string;
};

const ORDER_COLS = 'id,reference,status,payment_method,payment_status,payment_environment,is_test,total_piastres,shipping_piastres,first_name,last_name,email,created_at';
const ATTEMPT_COLS = 'id,order_id,environment,merchant_reference,amount_piastres,status,session_id,session_expires_at,last_checked_at,created_at';
const OPEN = new Set(['created', 'pending']);

async function loadOrder(orderId: string): Promise<OrderRow | null> {
  const { data, error } = await getAdminServiceSupabase().from('orders').select(ORDER_COLS).eq('id', orderId).maybeSingle();
  if (error) throw new Error('ORDER_LOOKUP_FAILED');
  return (data as OrderRow | null) ?? null;
}

async function loadAttempts(orderId: string): Promise<AttemptRow[]> {
  const { data, error } = await getAdminServiceSupabase().from('payment_attempts').select(ATTEMPT_COLS)
    .eq('order_id', orderId).order('created_at', { ascending: true }).limit(50);
  if (error) throw new Error('ATTEMPT_LOOKUP_FAILED');
  return (data as AttemptRow[] | null) ?? [];
}

export type StartPaymentResult =
  | { kind: 'session'; sessionId: string; merchantReference: string; environment: GeideaEnvironment; expiresAt: string | null }
  | { kind: 'already_paid' }
  | { kind: 'error'; code: 'NOT_PAYABLE' | 'GATEWAY_UNAVAILABLE' | 'GATEWAY_REJECTED' | 'ENVIRONMENT_CHANGED' };

/**
 * Opens (or reuses) a Geidea session for an order awaiting card payment. Amount = the order's stored
 * server-computed total; nothing from the browser is used. A still-valid open session is reused so a double
 * submit or reload never creates a second chargeable session; `forceNew` (customer retry) supersedes it.
 */
export async function startCardPayment(orderId: string, cfg: GeideaConfig, opts: { language: 'ar' | 'en'; forceNew?: boolean }): Promise<StartPaymentResult> {
  const order = await loadOrder(orderId);
  if (!order || order.payment_method !== 'card') return { kind: 'error', code: 'NOT_PAYABLE' };
  if (order.payment_status === 'paid' || order.payment_status === 'needs_review') return { kind: 'already_paid' };
  if (order.payment_status !== 'awaiting_payment' || order.status !== 'pending') return { kind: 'error', code: 'NOT_PAYABLE' };
  if (order.payment_environment !== cfg.environment) return { kind: 'error', code: 'ENVIRONMENT_CHANGED' };
  const amount = Number(order.total_piastres);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { kind: 'error', code: 'NOT_PAYABLE' };

  const admin = getAdminServiceSupabase();
  let attempts = await loadAttempts(orderId);
  if (attempts.some((a) => a.status === 'paid')) return { kind: 'already_paid' };

  if (opts.forceNew) {
    // Settle what the gateway already knows before superseding (a "failed" popup may still have paid).
    await reconcileOrder(orderId, { release: false, force: true });
    const fresh = await loadOrder(orderId);
    if (fresh?.payment_status === 'paid' || fresh?.payment_status === 'needs_review') return { kind: 'already_paid' };
    if (fresh?.payment_status !== 'awaiting_payment' || fresh.status !== 'pending') return { kind: 'error', code: 'NOT_PAYABLE' };
    attempts = await loadAttempts(orderId);
    const open = attempts.filter((a) => OPEN.has(a.status)).map((a) => a.id);
    if (open.length) {
      await admin.from('payment_attempts').update({ status: 'cancelled', updated_at: new Date().toISOString(),
        diagnostics: { superseded_by_retry: true } }).in('id', open).in('status', ['created', 'pending']);
    }
  } else {
    const reusable = [...attempts].reverse().find((a) => OPEN.has(a.status) && a.session_id && a.session_expires_at
      && Date.parse(a.session_expires_at) - Date.now() > 2 * 60_000 && a.amount_piastres === amount);
    if (reusable?.session_id) {
      return { kind: 'session', sessionId: reusable.session_id, merchantReference: reusable.merchant_reference,
        environment: reusable.environment, expiresAt: reusable.session_expires_at };
    }
  }
  if (attempts.length >= 10) return { kind: 'error', code: 'NOT_PAYABLE' };

  const merchantReference = merchantReferenceFor(order.reference || order.id.slice(0, 12), attempts.length + 1);
  const { data: inserted, error: insErr } = await admin.from('payment_attempts').insert({
    order_id: orderId,
    environment: cfg.environment,
    merchant_reference: merchantReference,
    amount_piastres: amount,
    currency: GEIDEA_CURRENCY,
    status: 'created',
  }).select('id').single();
  if (insErr || !inserted) return { kind: 'error', code: 'GATEWAY_UNAVAILABLE' };
  const attemptId = (inserted as { id: string }).id;

  const { data: items } = await admin.from('order_items').select('product_id,sku,product_name,quantity,unit_price_piastres')
    .eq('order_id', orderId).limit(80);
  const lineItems = ((items ?? []) as { product_id: string | null; sku: string | null; product_name: string | null; quantity: number; unit_price_piastres: number | null }[])
    .filter((it) => Number(it.unit_price_piastres) > 0 && it.quantity > 0)
    .map((it) => ({
      merchantItemId: String(it.product_id ?? '').slice(0, 60) || undefined,
      name: String(it.product_name ?? 'Product').slice(0, 100),
      sku: it.sku ? String(it.sku).slice(0, 60) : undefined,
      count: it.quantity,
      price: Number(formatAmount(Number(it.unit_price_piastres))),
    }));
  if (Number(order.shipping_piastres) > 0) {
    lineItems.push({ merchantItemId: 'delivery', name: 'Delivery', sku: undefined, count: 1, price: Number(formatAmount(Number(order.shipping_piastres))) });
  }

  const buildBody = (withDetails: boolean) => {
    const timestamp = geideaTimestamp();
    const body: Record<string, unknown> = {
      amount: Number(formatAmount(amount)),
      currency: GEIDEA_CURRENCY,
      timestamp,
      merchantReferenceId: merchantReference,
      signature: sessionSignature(cfg.publicKey, cfg.apiPassword, amount, GEIDEA_CURRENCY, merchantReference, timestamp),
      paymentOperation: 'Pay',
      language: opts.language,
      callbackUrl: cfg.callbackUrl,
    };
    if (withDetails) {
      const email = (order.email ?? '').trim();
      body.customer = {
        ...(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { email } : {}),
        firstName: (order.first_name ?? '').slice(0, 60) || undefined,
        lastName: (order.last_name ?? '').slice(0, 60) || undefined,
      };
      if (lineItems.length) body.order = { items: lineItems };
    }
    return body;
  };

  let result: Awaited<ReturnType<typeof geideaFetch>> | null = null;
  try {
    result = await geideaFetch(cfg, '/payment-intent/api/v2/direct/session', { method: 'POST', body: buildBody(true) });
    // Optional customer/item details must never block payment: retry once with the documented minimum.
    if (result.status === 400 || (result.json && String(result.json.responseCode ?? '') !== '000' && result.status < 500)) {
      result = await geideaFetch(cfg, '/payment-intent/api/v2/direct/session', { method: 'POST', body: buildBody(false) });
    }
  } catch {
    result = null;
  }
  const json = result?.json ?? null;
  const session = json?.session && typeof json.session === 'object' ? (json.session as Record<string, unknown>) : null;
  const sessionId = typeof session?.id === 'string' ? session.id : '';
  const ok = !!result && result.status >= 200 && result.status < 300 && String(json?.responseCode ?? '') === '000'
    && String(json?.detailedResponseCode ?? '000') === '000' && !!sessionId;
  const diag = {
    session_http: result?.status ?? 0,
    session_response_code: String(json?.responseCode ?? ''),
    session_detailed_code: String(json?.detailedResponseCode ?? ''),
    session_message: String(json?.detailedResponseMessage ?? json?.responseMessage ?? '').slice(0, 200),
  };
  if (!ok) {
    await admin.from('payment_attempts').update({ status: 'error', diagnostics: diag, updated_at: new Date().toISOString() }).eq('id', attemptId);
    return { kind: 'error', code: result ? 'GATEWAY_REJECTED' : 'GATEWAY_UNAVAILABLE' };
  }
  const expiresAt = typeof session?.expiryDate === 'string' && !Number.isNaN(Date.parse(session.expiryDate))
    ? new Date(session.expiryDate).toISOString()
    : new Date(Date.now() + 15 * 60_000).toISOString();
  await admin.from('payment_attempts').update({
    session_id: sessionId.slice(0, 100), session_expires_at: expiresAt, status: 'pending', diagnostics: diag,
    updated_at: new Date().toISOString(),
  }).eq('id', attemptId);
  return { kind: 'session', sessionId, merchantReference, environment: cfg.environment, expiresAt };
}

export async function lookupByMerchantReference(cfg: GeideaConfig, merchantReference: string): Promise<{ ok: boolean; json: unknown }> {
  try {
    const r = await geideaFetch(cfg, `/pgw/api/v1/direct/order?MerchantReferenceId=${encodeURIComponent(merchantReference)}`, { method: 'GET' });
    return { ok: r.status >= 200 && r.status < 300, json: r.json };
  } catch {
    return { ok: false, json: null };
  }
}

async function applyResult(attempt: AttemptRow, outcome: 'paid' | 'failed' | 'cancelled' | 'expired' | 'pending', look: LookupOutcome | null, diagnostics: Record<string, unknown>) {
  const { data, error } = await getAdminServiceSupabase().rpc('apply_card_payment_result', {
    p: {
      attempt_id: attempt.id,
      outcome,
      amount_piastres: look?.amountPiastres,
      currency: look?.currency,
      gateway_order_id: look?.gatewayOrderId,
      gateway_status: look?.gatewayStatus,
      gateway_detailed_status: look?.gatewayDetailedStatus,
      diagnostics,
    },
  });
  if (error) throw new Error('APPLY_FAILED');
  return data as { attempt_status: string; order_payment_status: string | null; newly_paid: boolean };
}

/**
 * Re-reads one attempt from Geidea (server-to-server, authenticated) and records the verified result.
 * This is the ONLY path that can mark a payment paid; callbacks and the browser just trigger it.
 */
export async function reconcileAttempt(attempt: AttemptRow, opts: { force?: boolean; diagnostics?: Record<string, unknown> } = {}) {
  if (attempt.status === 'paid') return { attempt_status: 'paid' };
  const last = attempt.last_checked_at ? Date.parse(attempt.last_checked_at) : 0;
  if (!opts.force && Date.now() - last < LOOKUP_THROTTLE_MS) return { attempt_status: attempt.status };
  const cfg = credentialsFor(attempt.environment);
  if (!cfg) return { attempt_status: attempt.status, error: 'CREDENTIALS_MISSING' };
  const res = await lookupByMerchantReference(cfg, attempt.merchant_reference);
  if (!res.ok) {
    await applyResult(attempt, 'pending', null, { ...opts.diagnostics, lookup_failed_at: new Date().toISOString() });
    return { attempt_status: attempt.status, error: 'LOOKUP_FAILED' };
  }
  const look = interpretOrderLookup(res.json, {
    merchantReferenceId: attempt.merchant_reference,
    amountPiastres: attempt.amount_piastres,
    environment: attempt.environment,
    publicKey: cfg.publicKey,
  });
  const diag = { ...opts.diagnostics, last_lookup: look.outcome, ...(look.reason ? { lookup_mismatch: look.reason } : {}) };
  if (look.outcome === 'paid') return applyResult(attempt, 'paid', look, diag);
  if (look.outcome === 'failed' || look.outcome === 'cancelled') {
    // Only final for attempts that are still open; a superseded attempt keeps its status.
    return applyResult(attempt, OPEN.has(attempt.status) ? look.outcome : 'pending', look, diag);
  }
  const expired = attempt.session_expires_at ? Date.parse(attempt.session_expires_at) + EXPIRY_GRACE_MS < Date.now()
    : Date.parse(attempt.created_at) + 15 * 60_000 + EXPIRY_GRACE_MS < Date.now();
  if (look.outcome === 'mismatch') return applyResult(attempt, 'pending', look, diag); // never paid; left for review
  if (expired && OPEN.has(attempt.status)) return applyResult(attempt, 'expired', look, diag);
  return applyResult(attempt, 'pending', look, diag);
}

export type OrderPaymentState = {
  orderId: string;
  reference: string | null;
  paymentStatus: string | null;
  orderStatus: string;
  environment: GeideaEnvironment | null;
  isTest: boolean;
  totalPiastres: number;
  lastAttemptStatus: string | null;
  canRetry: boolean;
};

/**
 * Reconciles every unsettled attempt of an order with Geidea; optionally releases the order (cancel + return
 * reserved stock) when nothing is paid or open and the retry window has passed.
 */
export async function reconcileOrder(orderId: string, opts: { release: boolean; force?: boolean }): Promise<OrderPaymentState | null> {
  let order = await loadOrder(orderId);
  if (!order || order.payment_method !== 'card') return null;
  let attempts = await loadAttempts(orderId);
  // Unsettled = open, or cancelled/failed/expired while the order still waits (a late 3-D Secure success can land).
  const toCheck = attempts.filter((a) => a.status !== 'paid' && a.session_id
    && (OPEN.has(a.status) || order!.payment_status === 'awaiting_payment' || a.status === 'error'));
  for (const a of toCheck.slice(-5)) {
    try {
      await reconcileAttempt(a, { force: opts.force });
    } catch {
      /* keep pending; next trigger retries */
    }
  }
  if (toCheck.length) {
    order = (await loadOrder(orderId)) ?? order;
    attempts = await loadAttempts(orderId);
  }
  const latest = attempts[attempts.length - 1] ?? null;
  const lastActivity = Math.max(Date.parse(order.created_at), ...attempts.map((a) => Date.parse(a.created_at)));
  const windowOver = Date.now() - lastActivity > RETRY_WINDOW_MS;
  if (opts.release && order.payment_status === 'awaiting_payment' && windowOver && !attempts.some((a) => OPEN.has(a.status) || a.status === 'paid')) {
    const outcome = latest?.status === 'failed' ? 'failed' : latest?.status === 'cancelled' ? 'cancelled' : 'expired';
    const { error } = await getAdminServiceSupabase().rpc('release_unpaid_card_order', {
      p_order_id: orderId, p_outcome: outcome, p_reason: `card payment ${outcome}; reservation released`,
    });
    if (!error) order = (await loadOrder(orderId)) ?? order;
  }
  return {
    orderId: order.id,
    reference: order.reference,
    paymentStatus: order.payment_status,
    orderStatus: order.status,
    environment: order.payment_environment,
    isTest: order.is_test === true,
    totalPiastres: Number(order.total_piastres) || 0,
    lastAttemptStatus: latest?.status ?? null,
    canRetry: order.payment_status === 'awaiting_payment' && order.status === 'pending' && attempts.length < 10,
  };
}

/** Callback entry: identify the attempt by merchant reference, then verify server-to-server. */
export async function handleCallbackReference(merchantReference: string, signatureValid: boolean | null) {
  const { data } = await getAdminServiceSupabase().from('payment_attempts').select(ATTEMPT_COLS)
    .eq('merchant_reference', merchantReference).maybeSingle();
  const attempt = data as AttemptRow | null;
  if (!attempt) return { found: false as const };
  const result = await reconcileAttempt(attempt, {
    force: true,
    diagnostics: { callback_at: new Date().toISOString(), callback_signature: signatureValid === null ? 'absent' : signatureValid ? 'valid' : 'invalid' },
  });
  return { found: true as const, result };
}

export async function attemptEnvironment(merchantReference: string): Promise<GeideaEnvironment | null> {
  const { data } = await getAdminServiceSupabase().from('payment_attempts').select('environment')
    .eq('merchant_reference', merchantReference).maybeSingle();
  const env = (data as { environment?: string } | null)?.environment;
  return env === 'test' || env === 'live' ? env : null;
}

/** Admin housekeeping: settle/release stale card orders (bounded; runs only when such orders exist). */
export async function reconcileStaleCardOrders(limit = 5): Promise<number> {
  const cutoff = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data } = await getAdminServiceSupabase().from('orders').select('id')
    .eq('payment_status', 'awaiting_payment').lt('created_at', cutoff).order('created_at', { ascending: true }).limit(limit);
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  for (const id of ids) {
    try {
      await reconcileOrder(id, { release: true });
    } catch {
      /* next run */
    }
  }
  return ids.length;
}

export const GEIDEA_SCRIPT_URL = GEIDEA_EGYPT_HPP_SCRIPT;
