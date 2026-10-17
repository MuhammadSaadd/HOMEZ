/** Raya category URLs used for GraphQL lookup (url_path filter). */

export type RayaCategorySlug =
  | 'small-appliances'
  | 'kitchen-appliances'
  | 'health-and-beauty'
  | 'hair-dryers'
  | 'hair-stylers'
  | 'hair-straighteners'
  | 'for-men'
  | 'for-women';

export interface RayaGraphqlProductNode {
  name: string;
  sku: string;
  url_key: string;
  image: { url: string } | null;
  media_gallery_entries: { file: string }[] | null;
  price_range: {
    minimum_price?: { final_price?: { value?: number | null } | null } | null;
  } | null;
}

export interface RayaFetchedProduct {
  name: string;
  sku: string;
  urlKey: string;
  productUrl: string;
  /** Final price in EGP from Raya (GraphQL value). */
  price: number | null;
  primaryImageUrl: string | null;
  /** Resolved absolute URLs for gallery (derived from media_gallery_entries). */
  galleryImageUrls: string[];
  categoryLabel: string;
  /** Source slug for bookkeeping. */
  categorySlug: RayaCategorySlug;
}

export interface RayaImportSummary {
  category: RayaCategorySlug;
  dryRun: boolean;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  imageUploaded: number;
  imageFailed: number;
  errors: number;
}
