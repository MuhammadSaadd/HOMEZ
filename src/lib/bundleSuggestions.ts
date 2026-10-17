import type { Product } from '@/types';
import { isCoffeeBeansOrCapsulesProduct, isCoffeeMachineProduct } from '@/lib/catalog/bundlePairs';

/** Max PDP “Pairs well with” carousel size */
const LIMIT = 4;

function eligiblePair(p: Product): boolean {
  if (p.visible === false) return false;
  if (!String(p.imageUrl ?? '').trim()) return false;
  const price = p.priceEGP ?? p.price;
  if (!Number.isFinite(price) || price <= 0) return false;
  const stock = Number(p.stockCount) || 0;
  return stock > 0;
}

/**
 * Complement current product when no bundle_items (or incomplete).
 * Coffee machine → beans/capsules; capsules/beans → machines.
 */
export function derivePairWellFromPool(main: Product, pool: Product[]): Product[] {
  const base = pool.filter((p) => p.id !== main.id && eligiblePair(p));

  if (isCoffeeMachineProduct(main)) {
    return base.filter(isCoffeeBeansOrCapsulesProduct).slice(0, LIMIT);
  }
  if (isCoffeeBeansOrCapsulesProduct(main)) {
    return base.filter(isCoffeeMachineProduct).slice(0, LIMIT);
  }

  /* Related category heuristic */
  const sameDept = base.filter((p) => (p.categorySlug || '') === (main.categorySlug || ''));
  if (sameDept.length >= LIMIT) return sameDept.slice(0, LIMIT);

  return base.slice(0, LIMIT);
}
