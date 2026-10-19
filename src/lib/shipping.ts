/**
 * Storefront display of the shipping rule. This MUST match the delivery setting in the database
 * (`store_settings.delivery.flat_fee_piastres`, seeded to 9000), because checkout is rejected when the
 * client total differs from the server total. Approved MVP rule: flat 90 EGP per order, no free-shipping
 * threshold, no tax line.
 */
export const FLAT_SHIPPING_FEE = 90;

export function shippingFor(_subtotal: number): number {
  return FLAT_SHIPPING_FEE;
}
