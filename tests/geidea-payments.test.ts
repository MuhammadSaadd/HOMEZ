// Geidea Checkout V2: fail-closed config, signatures (independent HMAC vectors), callback parsing/verification,
// server-to-server lookup interpretation (paid / failed / cancelled / pending / tampering) and order tokens.
import assert from 'node:assert/strict';
import {
  amountToPiastres,
  callbackSignature,
  credentialsFor,
  extractCallbackFields,
  formatAmount,
  geideaTimestamp,
  GEIDEA_LIVE_APPROVAL_VALUE,
  GEIDEA_LIVE_OWNER_TEST_VALUE,
  interpretOrderLookup,
  merchantReferenceFor,
  orderPaymentToken,
  resolveGeideaConfig,
  sessionSignature,
  verifyCallbackSignature,
} from '../src/lib/server/geideaCore';

let n = 0;
const ok = (c: unknown, m: string) => { n++; assert.ok(c, m); };
const eq = (a: unknown, b: unknown, m: string) => { n++; assert.deepEqual(a, b, m); };

// ---- config: fail closed -------------------------------------------------------------------------------
const testCreds = { GEIDEA_TEST_PUBLIC_KEY: 'pk_test', GEIDEA_TEST_API_PASSWORD: 'pw_test' };
const liveCreds = { GEIDEA_LIVE_PUBLIC_KEY: 'pk_live', GEIDEA_LIVE_API_PASSWORD: 'pw_live' };
eq(resolveGeideaConfig({}).reason, 'OFF', 'no mode = off');
eq(resolveGeideaConfig({ ...testCreds, ...liveCreds }).reason, 'OFF', 'credentials alone never enable payments');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test' }).reason, 'TEST_CREDENTIALS_MISSING', 'test needs creds');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds }).config?.environment, 'test', 'test mode');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds, ...liveCreds }).config?.publicKey, 'pk_test', 'test mode uses test creds only');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', ...liveCreds }).reason, 'LIVE_NOT_APPROVED', 'live needs approval');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: 'true', ...liveCreds }).reason, 'LIVE_NOT_APPROVED', 'approval value must be exact');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_APPROVAL_VALUE }).reason, 'LIVE_CREDENTIALS_MISSING', 'live needs live creds');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_APPROVAL_VALUE, ...testCreds, GEIDEA_LIVE_PUBLIC_KEY: 'pk_test', GEIDEA_LIVE_API_PASSWORD: 'x' }).reason,
  'LIVE_USES_TEST_CREDENTIALS', 'test creds can never be used for live');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_APPROVAL_VALUE, ...liveCreds }).config?.environment, 'live', 'live when fully approved');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_APPROVAL_VALUE, ...liveCreds }).config?.audience, 'public', 'approved live is public');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_OWNER_TEST_VALUE, ...liveCreds }).config?.audience, 'owner', 'staged live test is owner-only');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_OWNER_TEST_VALUE, ...liveCreds }).config?.publicKey, 'pk_live', 'staged live test uses live creds');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'live', GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_OWNER_TEST_VALUE, ...testCreds, GEIDEA_LIVE_PUBLIC_KEY: 'pk_live', GEIDEA_LIVE_API_PASSWORD: 'pw_test' }).reason,
  'LIVE_USES_TEST_CREDENTIALS', 'test password can never be used for live');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds }).config?.audience, 'owner', 'test is always owner-only');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds, GEIDEA_LIVE_APPROVED: GEIDEA_LIVE_APPROVAL_VALUE, ...liveCreds }).config?.audience, 'owner', 'live approval never opens test mode to the public');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds, GEIDEA_API_BASE: 'https://evil.example.com' }).reason, 'API_BASE_INVALID', 'gateway host pinned to geidea.net');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds, GEIDEA_CALLBACK_URL: 'http://x.test/cb' }).reason, 'CALLBACK_URL_NOT_HTTPS', 'callback must be https');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds }).config?.callbackUrl, 'https://www.homex-eg.com/api/payments/geidea/callback', 'default callback');
eq(resolveGeideaConfig({ GEIDEA_MODE: 'test', ...testCreds }).config?.apiBase, 'https://api.merchant.geidea.net', 'Egypt API host');
eq(credentialsFor('test', { ...testCreds })?.publicKey, 'pk_test', 'attempt env creds');
eq(credentialsFor('live', { ...testCreds }), null, 'no live creds -> null');

// ---- amounts ---------------------------------------------------------------------------------------------
eq(formatAmount(123450), '1234.50', '2 decimals');
eq(formatAmount(5), '0.05', 'piastres');
eq(formatAmount(100), '1.00', 'whole');
assert.throws(() => formatAmount(0)); n++;
assert.throws(() => formatAmount(12.5)); n++;
eq(amountToPiastres(1234.5), 123450, 'number amount');
eq(amountToPiastres('1234.50'), 123450, 'string amount');
eq(amountToPiastres('1234.5'), 123450, '1 decimal');
eq(amountToPiastres('1234.505'), null, '3 decimals rejected');
eq(amountToPiastres('-5'), null, 'negative rejected');
eq(amountToPiastres('abc'), null, 'garbage rejected');
ok(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/.test(geideaTimestamp(new Date('2026-11-26T10:00:00Z'))), 'timestamp format');
eq(geideaTimestamp(new Date('2026-11-26T10:00:00Z')), '2026/11/26 10:00:00', 'timestamp value (UTC)');

// ---- signatures (expected values computed independently with Python hmac/sha256/base64) ------------------
eq(sessionSignature('pk_test_123', 'secret_pw', 123450, 'EGP', 'HX-ABC-1', '2026/11/26 10:00:00'),
  'TxPw6ftDdk6IhtV6U3D26pAEiO9kkBQ700c/EINPr9g=', 'session signature matches reference HMAC');
const cbSig = callbackSignature('pk_test_123', 'secret_pw', {
  amount: '1234.50', currency: 'EGP', orderId: 'gw-order-1', status: 'Success', merchantReferenceId: 'HX-ABC-1', timestamp: '2026/11/26 10:05:00',
});
eq(cbSig, 'JctBeIBeeXrwIXD5U8mqAmQgUtjnqiVnUrzdZCJLPvM=', 'callback signature matches reference HMAC');

// ---- callback parsing / verification ----------------------------------------------------------------------
const cfg = { publicKey: 'pk_test_123', apiPassword: 'secret_pw' };
const cbBody = { order: { orderId: 'gw-order-1', amount: 1234.5, currency: 'EGP', status: 'Success', merchantReferenceId: 'HX-ABC-1' }, timeStamp: '2026/11/26 10:05:00', signature: cbSig };
const f = extractCallbackFields(cbBody)!;
eq(f.merchantReferenceId, 'HX-ABC-1', 'nested order reference');
ok(verifyCallbackSignature(cfg, f), 'valid callback signature (number amount normalised to 2dp)');
ok(!verifyCallbackSignature(cfg, { ...f, amount: '1.00' }), 'modified amount -> invalid');
ok(!verifyCallbackSignature(cfg, { ...f, currency: 'USD' }), 'wrong currency -> invalid');
ok(!verifyCallbackSignature(cfg, { ...f, status: 'Failed' }), 'modified status -> invalid');
ok(!verifyCallbackSignature(cfg, { ...f, signature: 'AAAA' }), 'bad signature -> invalid');
ok(!verifyCallbackSignature({ ...cfg, apiPassword: 'other' }, f), 'wrong key -> invalid');
ok(!verifyCallbackSignature(cfg, { ...f, signature: '' }), 'missing signature -> invalid');
eq(extractCallbackFields({ merchantReferenceId: 'HX-1', orderId: 'o', status: 'Failed' })?.status, 'Failed', 'top-level fields accepted');
eq(extractCallbackFields({ foo: 1 }), null, 'no reference -> null');
eq(extractCallbackFields('x'), null, 'non-object -> null');
eq(extractCallbackFields(null), null, 'null -> null');

// ---- lookup interpretation (the only source of truth for "paid") ----------------------------------------
const exp = { merchantReferenceId: 'HX-ABC-1', amountPiastres: 123450, environment: 'test' as const, publicKey: 'pk_test_123' };
const paidOrder = { orderId: 'g1', merchantReferenceId: 'HX-ABC-1', amount: 1234.5, currency: 'EGP', status: 'Success', detailedStatus: 'Paid', isTest: true, merchantPublicKey: 'pk_test_123' };
eq(interpretOrderLookup({ orders: [paidOrder], responseCode: '000' }, exp).outcome, 'paid', 'verified paid');
eq(interpretOrderLookup({ orders: [paidOrder] }, exp).gatewayOrderId, 'g1', 'gateway order id kept');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, amount: 1.0 }] }, exp).outcome, 'mismatch', 'modified amount never paid');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, amount: 1.0 }] }, exp).reason, 'AMOUNT', 'reason amount');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, currency: 'USD' }] }, exp).reason, 'CURRENCY', 'wrong currency never paid');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, isTest: false }] }, exp).reason, 'ENVIRONMENT', 'live payment never matches a test attempt');
eq(interpretOrderLookup({ orders: [paidOrder] }, { ...exp, environment: 'live' }).reason, 'ENVIRONMENT', 'test payment never matches a live attempt');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, merchantPublicKey: 'pk_other' }] }, exp).reason, 'MERCHANT', 'other merchant never paid');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, merchantReferenceId: 'HX-ABC-2' }] }, exp).outcome, 'not_found', 'other reference ignored');
eq(interpretOrderLookup({ orders: [] }, exp).outcome, 'not_found', 'missing order (no callback yet)');
eq(interpretOrderLookup(null, exp).outcome, 'not_found', 'empty body');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, status: 'Failed', detailedStatus: 'OrderFailed' }] }, exp).outcome, 'failed', 'failed');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, status: 'Failed', detailedStatus: 'Transaction Cancelled By User' }] }, exp).outcome, 'cancelled', 'cancelled by user');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, status: 'InProgress', detailedStatus: 'Authenticating' }] }, exp).outcome, 'pending', '3DS in progress stays pending');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, status: 'Success', detailedStatus: 'Authorized' }] }, exp).outcome, 'pending', 'authorized-not-paid is not paid');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, status: 'Failed', detailedStatus: 'OrderFailed', orderId: 'g0' }, paidOrder] }, exp).outcome, 'paid',
  'retry within one reference: a verified paid order wins');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, amount: 2 }, paidOrder] }, exp).outcome, 'paid', 'a matching paid order wins over a mismatching one');
eq(interpretOrderLookup({ orders: [{ ...paidOrder, isTest: undefined }] }, exp).outcome, 'paid', 'isTest absent -> other checks decide');

// ---- references / tokens -----------------------------------------------------------------------------------
eq(merchantReferenceFor('HX-1A2B3C4D5E', 2), 'HX-1A2B3C4D5E-2', 'merchant reference per attempt');
eq(merchantReferenceFor('HX-<x>', 0), 'HX-x-1', 'reference sanitized');
const t1 = orderPaymentToken('order-1', 'server-secret-123456');
ok(t1 !== orderPaymentToken('order-2', 'server-secret-123456'), 'token bound to order');
ok(t1 !== orderPaymentToken('order-1', 'other-secret-1234567'), 'token bound to secret');
ok(/^[A-Za-z0-9_-]{43}$/.test(t1), 'token is base64url sha256');

console.log(`geidea-payments: ${n} assertions passed`);
