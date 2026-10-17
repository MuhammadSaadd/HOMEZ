/**
 * Unified search entry point — shared by storefront suggest API and admin catalog API.
 *
 * Both public and admin search call the same normalization and query-building
 * functions. The only intentional difference: admin uses ADMIN_SEARCH_COLUMNS
 * (includes reference/source fields) while storefront uses STOREFRONT_SEARCH_COLUMNS.
 */

export {
  adminSearchQueryVariants as unifiedSearchVariants,
  buildProductSearchOrFragments as buildSearchOrFragments,
  normalizeArabicSearch,
  normalizeEnglishSearch,
  escapeIlikePattern,
  isUuidLike,
  STOREFRONT_SEARCH_COLUMNS,
  ADMIN_SEARCH_COLUMNS,
} from '@/lib/server/adminCatalogSearchNormalize';

export { smartSearchProducts, normalizeSearchText, collapseSearchWhitespace } from '@/lib/catalog/smartSearch';

/** Shared limits enforced in both storefront and admin suggest endpoints. */
export const SUGGEST_MIN_QUERY = 2;
export const SUGGEST_MAX_RESULTS = 5;
