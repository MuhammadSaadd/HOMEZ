/**
 * GA4 Data API (reporting) client, server-only. Aggregated reports only; nothing is stored.
 * Needs: GA4_PROPERTY_ID (numeric property ID, not the G- measurement ID) and a Google service account
 * with Viewer access on that property: GA4_SERVICE_ACCOUNT_JSON (the key file JSON), or
 * GA4_CLIENT_EMAIL + GA4_PRIVATE_KEY.
 */
import { createSign } from 'node:crypto';

type Creds = { propertyId: string; clientEmail: string; privateKey: string };

export function ga4MissingConfig(): string[] {
  const missing: string[] = [];
  const prop = process.env.GA4_PROPERTY_ID?.trim() ?? '';
  if (!/^\d{5,15}$/.test(prop)) missing.push('GA4_PROPERTY_ID (numeric GA4 property ID)');
  if (!readCreds(true)) missing.push('GA4_SERVICE_ACCOUNT_JSON (service account key with Viewer access to the property)');
  return missing;
}

function readCreds(skipProperty = false): Creds | null {
  const propertyId = process.env.GA4_PROPERTY_ID?.trim() ?? '';
  if (!skipProperty && !/^\d{5,15}$/.test(propertyId)) return null;
  let clientEmail = process.env.GA4_CLIENT_EMAIL?.trim() ?? '';
  let privateKey = (process.env.GA4_PRIVATE_KEY ?? '').replace(/\\n/g, '\n').trim();
  const json = process.env.GA4_SERVICE_ACCOUNT_JSON?.trim();
  if (json) {
    try {
      const parsed = JSON.parse(json) as { client_email?: string; private_key?: string };
      clientEmail = parsed.client_email?.trim() || clientEmail;
      privateKey = (parsed.private_key ?? privateKey).replace(/\\n/g, '\n').trim();
    } catch {
      return null;
    }
  }
  if (!clientEmail || !privateKey.includes('PRIVATE KEY')) return null;
  return { propertyId, clientEmail, privateKey };
}

let tokenCache: { token: string; exp: number } | null = null;

async function accessToken(c: Creds): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: c.clientEmail,
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(c.privateKey).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !body.access_token) throw new Error('GA4_AUTH_FAILED');
  tokenCache = { token: body.access_token, exp: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return body.access_token;
}

export type Ga4Request = {
  dimensions?: string[];
  metrics: string[];
  orderBy?: { metric?: string; dimension?: string; desc?: boolean };
  limit?: number;
};
export type Ga4Row = { d: string[]; m: number[] };

/** Runs up to 5 reports per call over one date range (GA4 batchRunReports). */
export async function ga4Batch(range: { startDate: string; endDate: string }, requests: Ga4Request[]): Promise<Ga4Row[][]> {
  const c = readCreds();
  if (!c) throw new Error('GA4_NOT_CONFIGURED');
  const token = await accessToken(c);
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${c.propertyId}:batchRunReports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requests: requests.map((r) => ({
        dateRanges: [range],
        dimensions: (r.dimensions ?? []).map((name) => ({ name })),
        metrics: r.metrics.map((name) => ({ name })),
        limit: r.limit ?? 10,
        ...(r.orderBy
          ? { orderBys: [r.orderBy.metric ? { metric: { metricName: r.orderBy.metric }, desc: r.orderBy.desc ?? true } : { dimension: { dimensionName: r.orderBy.dimension }, desc: r.orderBy.desc ?? false }] }
          : {}),
      })),
    }),
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as {
    reports?: { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] }[];
    error?: { status?: string };
  };
  if (!res.ok) throw new Error(res.status === 403 ? 'GA4_PERMISSION_DENIED' : `GA4_REQUEST_FAILED_${res.status}`);
  return (body.reports ?? []).map((rep) => (rep.rows ?? []).map((row) => ({
    d: (row.dimensionValues ?? []).map((v) => v.value ?? ''),
    m: (row.metricValues ?? []).map((v) => Number(v.value ?? 0) || 0),
  })));
}
