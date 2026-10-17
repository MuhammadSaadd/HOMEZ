export const KNOWN_BRANDS = [
  'DeLonghi',
  'Philips',
  'Tefal',
  'Braun',
  'Kenwood',
  'Moulinex',
  'Arzum',
  'Black+Decker',
  'Bosch',
  'Siemens',
  'Samsung',
  'LG',
  'Panasonic',
  'Toshiba',
  'Sharp',
  'Midea',
  'Tornado',
  'Fresh',
  'Unionaire',
  'Beko',
  'Ariston',
  'Hoover',
  'Karcher',
  'Xiaomi',
  'Oral-B',
  'Beurer',
  'Omron',
  'Babyliss',
  'Remington',
  'Rowenta',
  'Krups',
  'Nespresso',
  'Dolce Gusto',
] as const;

export function mergeBrands(...sources: Array<Array<string | null | undefined>>) {
  const map = new Map<string, string>();
  for (const source of sources) {
    source.forEach((brand) => {
      const label = (brand ?? '').trim();
      if (!label) return;
      const key = label.toLowerCase();
      if (!map.has(key)) map.set(key, label);
    });
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}
