import {
  compareSmartSearchProducts,
  computeSmartSearchScore,
  computeSmartSearchScoreWithVariants,
  expandSearchQuery,
  normalizeDigitsForSearch,
  normalizeSearchText,
  collapseBrandSynonymsForSearch,
} from '@/lib/catalog/smartSearch';
import { Category, Product } from '@/types';

export { normalizeDigitsForSearch, normalizeSearchText } from '@/lib/catalog/smartSearch';

/** @deprecated use collapseBrandSynonymsForSearch — kept for internal call sites */
export function collapseBrandSynonyms(blob: string): string {
  return collapseBrandSynonymsForSearch(blob);
}

export function normalizeSearchTokens(value: string): string[] {
  return normalizeSearchText(value).split(/\s+/).filter(Boolean);
}

function levenshtein(left: string, right: string) {
  if (left === right) return 0;
  if (!left) return right.length;
  if (!right) return left.length;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = Array.from({ length: right.length + 1 }, () => 0);
  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    for (let j = 0; j <= right.length; j += 1) previous[j] = current[j];
  }
  return previous[right.length];
}

function fuzzyTokenMatch(queryToken: string, candidateToken: string) {
  if (!queryToken.length || !candidateToken.length) return false;
  if (candidateToken.includes(queryToken) || queryToken.includes(candidateToken)) return true;
  if (queryToken.length < 3 || candidateToken.length < 3) return false;
  const distance = levenshtein(queryToken, candidateToken);
  return distance <= (queryToken.length <= 5 ? 1 : 2);
}

export function computeProductSearchScore(query: string, product: Product): number {
  return computeSmartSearchScoreWithVariants(query, product);
}

export function productSearchScore(query: string, product: Product): number {
  return computeSmartSearchScoreWithVariants(query, product);
}

export function compareProductsSmartSearch(query: string, a: Product, b: Product): number {
  return compareSmartSearchProducts(query, a, b);
}

export function categorySearchScore(query: string, category: Category) {
  const expanded = expandSearchQuery(query).synonymExpanded || normalizeSearchText(query);
  const fields = [category.name, category.nameAr, category.slug, category.description, category.descriptionAr];
  return Math.max(...fields.map((field) => fieldLevelScore(expanded, field ?? '')));
}

function fieldLevelScore(expandedNormalizedQuery: string, candidate: string) {
  const normalizedQuery = expandedNormalizedQuery;
  const normalizedCandidate = normalizeSearchText(candidate);
  if (!normalizedQuery || !normalizedCandidate) return 0;
  if (normalizedCandidate === normalizedQuery) return 100;
  if (normalizedCandidate.includes(normalizedQuery)) return 70;

  const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const candidateTokens = normalizeSearchText(candidate).split(/\s+/).filter(Boolean);
  if (!queryTokens.length || !candidateTokens.length) return 0;

  return queryTokens.reduce((accumulator, qt) => {
    const inner = candidateTokens.reduce((best, nt) => {
      if (nt === qt) return Math.max(best, 34);
      if (nt.includes(qt) || qt.includes(nt)) return Math.max(best, 22);
      if (fuzzyTokenMatch(qt, nt)) return Math.max(best, 10);
      return best;
    }, 0);
    return accumulator + inner;
  }, 0);
}

export function getSearchSuggestions(query: string, products: Product[], categories: Category[]) {
  const productSuggestions = products
    .map((product) => ({ product, score: computeSmartSearchScoreWithVariants(query, product) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || compareSmartSearchProducts(query, left.product, right.product))
    .slice(0, 5)
    .map((item) => item.product);

  const categorySuggestions = categories
    .map((category) => ({ category, score: categorySearchScore(query, category) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 5)
    .map((item) => item.category);

  return { productSuggestions, categorySuggestions };
}
