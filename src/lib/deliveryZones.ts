import { FLAT_SHIPPING_FEE } from '@/lib/shipping';

/**
 * Delivery destinations offered at checkout. Shared by the checkout form and the server, so a city
 * that is not listed here (or is listed but not enabled) cannot be ordered to.
 *
 * A governorate is offered only when it has a confirmed fee AND at least one confirmed city.
 * The database (`create_order_atomic`) still charges the single flat fee from
 * `store_settings.delivery`, so a governorate whose fee differs from FLAT_SHIPPING_FEE stays disabled
 * until per-zone pricing exists there too.
 *
 * Beheira: the client has not yet confirmed which Beheira cities are served or the Beheira delivery
 * fee. Add the confirmed cities and fee below; nothing else needs to change for an EGP 90 fee.
 */
export type DeliveryCity = { value: string; en: string; ar: string };
export type DeliveryGovernorate = {
  value: string;
  en: string;
  ar: string;
  /** EGP per order; null = not confirmed (governorate disabled). */
  feeEgp: number | null;
  cities: DeliveryCity[];
};

export const DELIVERY_GOVERNORATES: DeliveryGovernorate[] = [
  {
    value: 'alexandria',
    en: 'Alexandria',
    ar: 'الإسكندرية',
    feeEgp: 90,
    cities: [{ value: 'Alexandria', en: 'Alexandria', ar: 'الإسكندرية' }],
  },
  {
    value: 'beheira',
    en: 'Beheira',
    ar: 'البحيرة',
    feeEgp: null, // awaiting client confirmation
    cities: [], // awaiting client confirmation, e.g. { value: 'Damanhour', en: 'Damanhour', ar: 'دمنهور' }
  },
];

function isEnabled(g: DeliveryGovernorate): boolean {
  return g.feeEgp === FLAT_SHIPPING_FEE && g.cities.length > 0;
}

export function enabledGovernorates(): DeliveryGovernorate[] {
  return DELIVERY_GOVERNORATES.filter(isEnabled);
}

/** Value stored in `orders.city`: the city alone for Alexandria (unchanged), "City, Governorate" elsewhere. */
function storedCity(g: DeliveryGovernorate, c: DeliveryCity): string {
  return c.en === g.en ? c.en : `${c.en}, ${g.en}`;
}

/**
 * Returns the stored city label for an enabled destination, or null when it is not served.
 * `governorate` may be empty for checkout pages loaded before the governorate field existed.
 */
export function resolveDeliveryCity(governorate: string, city: string): string | null {
  const gov = governorate.trim().toLowerCase();
  const cityKey = city.trim().toLowerCase();
  if (!cityKey) return null;
  for (const g of enabledGovernorates()) {
    if (gov && g.value !== gov) continue;
    const hit = g.cities.find((c) => c.value.toLowerCase() === cityKey);
    if (hit) return storedCity(g, hit);
  }
  return null;
}
