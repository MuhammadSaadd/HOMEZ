/**
 * Ad click attribution captured from the entry URL before any in-app navigation can drop it.
 *
 * GA4 (gtag) and the Meta Pixel read gclid / wbraid / gbraid / fbclid from the landing URL themselves
 * and keep them in their own first-party cookies (_gcl_aw, _fbc). This module keeps a small first-party
 * copy of the entry click IDs / UTMs (no personal data) taken from the URL recorded before
 * hydration, as a fallback record of the campaign that brought the visitor.
 */
const CLICK_PARAMS = ['gclid', 'wbraid', 'gbraid', 'fbclid'] as const;
const UTM_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'] as const;
const STORAGE_KEY = 'hx_attribution';
const VALUE_PATTERN = /^[A-Za-z0-9._~\-]{1,200}$/;

export type Attribution = { params: Record<string, string>; landingPath: string; ts: number };

let landingHref: string | null = null;

/** Run once on the first client render. Returns the entry URL. */
export function captureLandingAttribution(): string {
  if (landingHref) return landingHref;
  // Set by an inline script in the store layout before hydration, so in-page URL rewrites cannot drop it.
  const early = (window as Window & { __hxLanding?: string }).__hxLanding;
  landingHref = typeof early === 'string' && early ? early : window.location.href;
  try {
    const search = new URL(landingHref).searchParams;
    const params: Record<string, string> = {};
    for (const key of [...CLICK_PARAMS, ...UTM_PARAMS]) {
      const v = search.get(key)?.trim();
      if (v && VALUE_PATTERN.test(v)) params[key] = v;
    }
    // Only a new ad/campaign click replaces the stored attribution; plain visits keep it.
    if (Object.keys(params).length > 0) {
      const record: Attribution = { params, landingPath: new URL(landingHref).pathname, ts: Date.now() };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    /* storage blocked: the trackers' own cookies still hold the click IDs */
  }
  return landingHref;
}
