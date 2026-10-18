/**
 * Storefront display of the shipping rule. This MUST match the server rule in
 * `src/lib/server/storeCheckout.ts` (free from 500 EGP, otherwise 50 EGP), because checkout is
 * rejected when the client total differs from the server total. The rule itself is unconfirmed
 * for homeX; see docs/stage-1-frontend-report.md (B8) and docs/stage-2-plan.md.
 */
export const FREE_SHIPPING_THRESHOLD = 500;
export const FLAT_SHIPPING_FEE = 50;

export function shippingFor(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
}
