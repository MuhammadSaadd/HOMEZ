/**
 * November campaign window. It ends at 30 Nov 2026 23:59:59 Cairo time; at 1 Dec 2026 00:00 Cairo (UTC+2 in
 * November) the countdown, the November Picks section and the "November Pick" labels disappear for good.
 * This is the end of a seasonal product selection, not a promise that prices change afterwards.
 */
export const NOVEMBER_CAMPAIGN_END_MS = Date.parse('2026-12-01T00:00:00+02:00');

export function isNovemberCampaignLive(now: number = Date.now()): boolean {
  return now < NOVEMBER_CAMPAIGN_END_MS;
}

/** Remaining time split into whole days/hours/minutes/seconds (never negative). */
export function countdownParts(now: number, end: number = NOVEMBER_CAMPAIGN_END_MS) {
  const total = Math.max(0, Math.floor((end - now) / 1000));
  return { total, days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}
