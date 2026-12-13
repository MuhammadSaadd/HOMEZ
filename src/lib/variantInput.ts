/** Admin color/variant input -> product_variants columns (stock is handled separately, through adjust_stock). */
export type VariantIn = {
  id?: string;
  variantName?: string;
  variant_name?: string;
  variantNameAr?: string;
  color?: string;
  colorAr?: string;
  size?: string;
  capacity?: string;
  sku?: string;
  price?: number | string | null;
  stock?: number | string;
  image?: string | null;
};

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function variantInputHasData(v: VariantIn): boolean {
  return Boolean(
    text(v.variantName ?? v.variant_name, 480) || text(v.color, 120) || text(v.size, 120) || text(v.capacity, 120)
    || text(v.sku, 120) || (v.price != null && String(v.price).trim() !== '') || Number(v.stock) > 0 || text(v.image, 2048),
  );
}

export function buildVariantRow(v: VariantIn, sortOrder: number) {
  const color = text(v.color, 120);
  const size = text(v.size, 120);
  const capacity = text(v.capacity, 120);
  const name = text(v.variantName ?? v.variant_name, 480) || [color, size, capacity].filter(Boolean).join(' / ') || 'Variant';
  let price: number | null = null;
  if (v.price != null && String(v.price).trim() !== '') {
    const n = Number(v.price);
    if (Number.isFinite(n) && n > 0) price = Math.round(n * 100) / 100;
  }
  return {
    variant_name: name,
    variant_name_ar: text(v.variantNameAr, 480) || text(v.colorAr, 120) || null,
    color: color || null,
    color_ar: text(v.colorAr, 120) || null,
    size: size || null,
    capacity: capacity || null,
    sku: text(v.sku, 120) || null,
    price,
    image: text(v.image, 2048) || null,
    sort_order: sortOrder,
  };
}
