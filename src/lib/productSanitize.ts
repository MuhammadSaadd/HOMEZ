import type { Product } from '@/types';

/**
 * Drops import/ops/reference fields so storefront code, carts, and localStorage
 * never retain competitor/source metadata loaded from occasional `select('*')` paths.
 */
export function sanitizeProductForPublic(product: Product): Product {
  return {
    ...product,
    competitorName: undefined,
    competitorUrl: undefined,
    referenceSource: undefined,
    referenceUrl: undefined,
    imageSourceUrl: undefined,
    sourceConfidence: undefined,
    sourceNotes: undefined,
    marketReferenceSource: undefined,
    marketReferenceUrl: undefined,
    productPageUrl: undefined,
    expectedLocalFilename: undefined,
    activationStatus: undefined,
    priceStrategy: undefined,
    correctionNotes: undefined,
  };
}
