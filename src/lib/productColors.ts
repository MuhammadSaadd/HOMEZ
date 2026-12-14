/** One color of a product sold in colors, as the storefront cards receive it (/api/storefront/product-colors). */
export type PublicProductColor = {
  id: string;
  color: string;
  colorAr: string | null;
  /** Null: the color sells at the product price. */
  price: number | null;
  /** This color's own documented previous price, when above its price. */
  oldPrice: number | null;
  inStock: boolean;
};

/**
 * The color a card's "From" price describes: the cheapest color in stock, else the cheapest color. Matches the
 * database rollup (products_variant_rollup_guard), so the card's price and this color's market reference agree.
 */
export function fromColorOf(colors: PublicProductColor[] | undefined): PublicProductColor | null {
  const priced = (colors ?? []).filter((c) => c.price != null && c.price > 0);
  if (!priced.length) return null;
  const pool = priced.some((c) => c.inStock) ? priced.filter((c) => c.inStock) : priced;
  return pool.reduce((best, c) => (c.price! < best.price! ? c : best));
}
