export function formatNumber(value: number, language: 'en' | 'ar' = 'en') {
  return new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPrice(value: number, language: 'en' | 'ar' = 'en') {
  return `${formatNumber(value, language)} EGP`;
}
