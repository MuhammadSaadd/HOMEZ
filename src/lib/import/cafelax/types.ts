export type CafelaxCategorySlug = 'espresso-coffee' | 'coffee-capsules' | 'coffee-accessories';

export interface CafelaxProduct {
  id: number;
  handle: string;
  title: string;
  body_html?: string;
  product_type?: string;
  images?: Array<{ src: string }>;
  variants?: Array<{
    price?: string;
    compare_at_price?: string | null;
    sku?: string | null;
  }>;
}
