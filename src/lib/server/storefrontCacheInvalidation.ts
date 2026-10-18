import 'server-only';

import { revalidateTag } from 'next/cache';

export const STOREFRONT_CATALOG_TAG = 'storefront-catalog';
export const STOREFRONT_CATEGORIES_TAG = 'storefront-categories';
export const STOREFRONT_HOMEPAGE_TAG = 'storefront-homepage';

/** Invalidate public product listings after a successful admin product mutation. */
export function revalidateStorefrontCatalog() {
  revalidateTag(STOREFRONT_CATALOG_TAG);
}

/** Invalidate public category navigation after a successful admin category mutation. */
export function revalidateStorefrontCategories() {
  revalidateTag(STOREFRONT_CATEGORIES_TAG);
}

/** Invalidate public homepage CMS rows after a successful admin homepage mutation. */
export function revalidateStorefrontHomepage() {
  revalidateTag(STOREFRONT_HOMEPAGE_TAG);
}
