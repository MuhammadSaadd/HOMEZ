/**
 * Number and price formatting for the storefront.
 *
 * Digits are always Latin (0-9) in both languages. Arabic pages already show Latin digits in model
 * numbers, phone numbers and filter labels, and a single digit system stops mixed Arabic/Latin
 * text from visually reversing numbers inside RTL layouts.
 */
export function formatNumber(value: number, _language: 'en' | 'ar' = 'en') {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

/** "5,750 EGP" in English, "5,750 ج.م" in Arabic. */
export function formatPrice(value: number, language: 'en' | 'ar' = 'en') {
  return `${formatNumber(value, language)} ${language === 'ar' ? 'ج.م' : 'EGP'}`;
}

/** "12 products" / "12 منتجًا" with correct Arabic number agreement (1, 2, 3-10, 11+). */
export function productCountPhrase(n: number, language: 'en' | 'ar' = 'en') {
  if (language !== 'ar') return `${n} ${n === 1 ? 'product' : 'products'}`;
  if (n === 1) return 'منتج واحد';
  if (n === 2) return 'منتجان';
  return n <= 10 ? `${n} منتجات` : `${n} منتجًا`;
}
