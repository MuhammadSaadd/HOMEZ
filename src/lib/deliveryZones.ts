/**
 * Delivery destinations and per-governorate shipping fees. Shared by the checkout form and the server,
 * so a governorate that is not listed here cannot be ordered to, and the fee shown at checkout is the
 * fee the server sends to `create_order_atomic` (which rejects the order if the client total differs).
 *
 * Fee tiers (owner instruction 2026-11-16):
 *  - 90 EGP:  Alexandria and Beheira (incl. Kafr El Dawwar)
 *  - 110 EGP: beyond Alexandria/Beheira up to and including Cairo (Delta, Greater Cairo, Canal, Matrouh)
 *  - 120 EGP: beyond Cairo (Upper Egypt, Red Sea, New Valley, Sinai)
 *
 * `cities`: a fixed list renders a dropdown; null means the customer types the city/town.
 */
export type DeliveryCity = { value: string; en: string; ar: string };
export type DeliveryGovernorate = {
  value: string;
  en: string;
  ar: string;
  /** EGP per order. */
  feeEgp: number;
  cities: DeliveryCity[] | null;
};

const g = (value: string, en: string, ar: string, feeEgp: number, cities: DeliveryCity[] | null = null): DeliveryGovernorate => (
  { value, en, ar, feeEgp, cities }
);

export const DELIVERY_GOVERNORATES: DeliveryGovernorate[] = [
  g('alexandria', 'Alexandria', 'الإسكندرية', 90, [{ value: 'Alexandria', en: 'Alexandria', ar: 'الإسكندرية' }]),
  g('beheira', 'Beheira', 'البحيرة', 90),

  g('matrouh', 'Matrouh', 'مطروح', 110),
  g('kafr_el_sheikh', 'Kafr El Sheikh', 'كفر الشيخ', 110),
  g('gharbia', 'Gharbia', 'الغربية', 110),
  g('menoufia', 'Menoufia', 'المنوفية', 110),
  g('dakahlia', 'Dakahlia', 'الدقهلية', 110),
  g('damietta', 'Damietta', 'دمياط', 110),
  g('sharqia', 'Sharqia', 'الشرقية', 110),
  g('qalyubia', 'Qalyubia', 'القليوبية', 110),
  g('cairo', 'Cairo', 'القاهرة', 110),
  g('giza', 'Giza', 'الجيزة', 110),
  g('port_said', 'Port Said', 'بورسعيد', 110),
  g('ismailia', 'Ismailia', 'الإسماعيلية', 110),
  g('suez', 'Suez', 'السويس', 110),

  g('fayoum', 'Fayoum', 'الفيوم', 120),
  g('beni_suef', 'Beni Suef', 'بني سويف', 120),
  g('minya', 'Minya', 'المنيا', 120),
  g('assiut', 'Assiut', 'أسيوط', 120),
  g('sohag', 'Sohag', 'سوهاج', 120),
  g('qena', 'Qena', 'قنا', 120),
  g('luxor', 'Luxor', 'الأقصر', 120),
  g('aswan', 'Aswan', 'أسوان', 120),
  g('red_sea', 'Red Sea', 'البحر الأحمر', 120),
  g('new_valley', 'New Valley', 'الوادي الجديد', 120),
  g('north_sinai', 'North Sinai', 'شمال سيناء', 120),
  g('south_sinai', 'South Sinai', 'جنوب سيناء', 120),
];

export const MIN_DELIVERY_FEE = Math.min(...DELIVERY_GOVERNORATES.map((x) => x.feeEgp));
export const MAX_DELIVERY_FEE = Math.max(...DELIVERY_GOVERNORATES.map((x) => x.feeEgp));

export function enabledGovernorates(): DeliveryGovernorate[] {
  return DELIVERY_GOVERNORATES;
}

export function findGovernorate(value: string): DeliveryGovernorate | undefined {
  const key = value.trim().toLowerCase();
  return key ? DELIVERY_GOVERNORATES.find((x) => x.value === key) : undefined;
}

/** Shipping fee in EGP for a governorate key, or null when it is not served. */
export function deliveryFeeFor(governorate: string): number | null {
  return findGovernorate(governorate)?.feeEgp ?? null;
}

const MAX_CITY_LEN = 50;

/**
 * Resolves a destination to the label stored in `orders.city` and its fee, or null when not served.
 * Alexandria keeps the plain "Alexandria" label; elsewhere it is "City, Governorate".
 * `governorate` may be empty for checkout pages loaded before the governorate field existed; only the
 * fixed-list cities (Alexandria) resolve then.
 */
export function resolveDelivery(governorate: string, city: string): { city: string; feeEgp: number } | null {
  const cityText = city.replace(/\s+/g, ' ').trim();
  if (!cityText) return null;
  const candidates = governorate.trim() ? [findGovernorate(governorate)].filter(Boolean) as DeliveryGovernorate[] : DELIVERY_GOVERNORATES;
  for (const gov of candidates) {
    if (gov.cities) {
      const hit = gov.cities.find((c) => c.value.toLowerCase() === cityText.toLowerCase());
      if (hit) return { city: hit.en === gov.en ? hit.en : `${hit.en}, ${gov.en}`, feeEgp: gov.feeEgp };
    } else if (governorate.trim()) {
      const label = cityText.slice(0, MAX_CITY_LEN).trim();
      return { city: label.toLowerCase() === gov.en.toLowerCase() ? gov.en : `${label}, ${gov.en}`, feeEgp: gov.feeEgp };
    }
  }
  return null;
}
