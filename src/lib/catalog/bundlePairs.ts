import type { Product } from '@/types';
import { normalizeCatalogCategory } from '@/lib/catalog/categoryNormalizer';

export function normalizedCoffeeFamily(p: Product) {
  return normalizeCatalogCategory({
    category: p.category,
    subcategory: p.subcategory,
    name: p.name_en || p.name,
  });
}

export function isCoffeeMachineProduct(p: Product): boolean {
  const { parent, child } = normalizedCoffeeFamily(p);
  return parent === 'Coffee Machines' || child === 'Coffee Machines' || child === 'Espresso Machines';
}

export function isCoffeeBeansOrCapsulesProduct(p: Product): boolean {
  const { parent, child } = normalizedCoffeeFamily(p);
  return parent === 'Coffee' && ['Coffee Beans', 'Espresso Coffee', 'Capsules', 'Coffee'].includes(child);
}
