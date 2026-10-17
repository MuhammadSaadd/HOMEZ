/** Normalizes Egyptian phone-ish input without blocking valid mobiles and common landlines. */
export function normalizePhoneDigits(raw: string): string {
  let s = raw.trim().replace(/[\s-().]/g, '');
  if (s.startsWith('+20')) s = s.slice(3);
  if (s.startsWith('0020')) s = s.slice(4);
  return s.replace(/\D/g, '');
}

export function isValidEgyptianPhoneLoose(normalizedDigits: string): boolean {
  if (!normalizedDigits) return false;
  if (normalizedDigits.length < 10 || normalizedDigits.length > 15) return false;
  /* Mobile carriers */
  if (/^01[0125]\d{8}$/.test(normalizedDigits)) return true;
  /* Cairo / Giza-style landlines */
  if (/^02\d{8,9}$/.test(normalizedDigits)) return true;
  /* Common national landline prefixes (governorate / ISP / short codes avoided) */
  if (/^0[3-9]\d{8,10}$/.test(normalizedDigits)) return true;
  return false;
}

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}
