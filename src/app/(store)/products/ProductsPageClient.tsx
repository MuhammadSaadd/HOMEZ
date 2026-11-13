'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight, PackageSearch, SlidersHorizontal, X } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import ServiceState from '@/components/ui/ServiceState';
import { seedDepartmentAvailability } from '@/lib/departmentAvailability';
import { getActiveCategoryRows, getCatalogIndexRaw, invalidateCatalogIndex } from '@/lib/catalogIndexClient';
import { productCountPhrase } from '@/lib/format';
import SupportBeforeBuy from '@/components/ui/SupportBeforeBuy';
import { useLanguage } from '@/context/LanguageContext';
import { PUBLIC_CATEGORY_SELECT } from '@/lib/publicCatalogSelect';
import { supabase } from '@/lib/supabase';
import { normalizeCategory, normalizeProduct } from '@/lib/storefront';
import { getSearchSuggestions } from '@/lib/search';
import {
  collapseSearchWhitespace,
  getSearchQueryCorrection,
  normalizeSearchText,
} from '@/lib/catalog/smartSearch';
import { Category, Product } from '@/types';
import { resolveRetailDepartment } from '@/lib/categoryAuthority';
import { isSparePartsCategory } from '@/lib/retailNav';
import { normalizeBrandFilterKey, publicBrandLabel } from '@/lib/brandDisplay';
import {
  RETAIL_CHILD_CHIPS,
  STOREFRONT_PARENT_NAV,
  productMatchesRetailShelf,
} from '@/lib/catalog/retailBrowsing';
import { PARENT_SLUG_TO_LABEL } from '@/lib/catalog/canonicalTaxonomy';
import {
  normalizeUiProductShapeFromProduct,
  smartSortProducts,
} from '@/lib/homepageMerchandising';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { ORDERING_ENABLED } from '@/lib/sitePublic';

function storefrontBrandDisplay(b: string | undefined | null): string {
  return publicBrandLabel(b);
}

function isJunkBrandLabel(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  return ['unknown', 'n/a', 'na', '-', '--', 'none', 'null'].includes(normalized);
}

function labelPriceBand(pb: 'all' | 'under-2000' | '2000-10000' | 'over-10000', ar: boolean): string {
  if (pb === 'under-2000') return ar ? 'أقل من 2,000 ج.م' : 'Under 2,000 EGP';
  if (pb === '2000-10000') return ar ? '2,000 - 10,000 ج.م' : '2,000 - 10,000 EGP';
  if (pb === 'over-10000') return ar ? 'أكثر من 10,000 ج.م' : 'Over 10,000 EGP';
  return '';
}

function retailParentGuide(slug: string, ar: boolean): string | null {
  const copy: Partial<Record<string, { en: string; ar: string }>> = {
    coffee: {
      en: 'Browse beans, capsules, ground coffee, and coffee essentials.',
      ar: 'تصفح الحبوب، الكبسولات، المطحون، ومستلزمات القهوة.',
    },
    'coffee-machines': {
      en: 'Choose from espresso, capsule, and automatic machines for home use.',
      ar: 'اختر من ماكينات الإسبريسو، الكبسولات، والأجهزة الأوتوماتيك للمنزل.',
    },
    'kitchen-appliances': {
      en: 'Daily-use appliances for cooking, prep, and kitchen convenience.',
      ar: 'أجهزة عملية للطهي والتحضير وراحة المطبخ اليومية.',
    },
    'small-appliances': {
      en: 'Home cleaning, ironing, heating, and compact household essentials.',
      ar: 'تنظيف منزلي، كيّ، تدفئة، وأجهزة منزلية مدمجة.',
    },
    'personal-care': {
      en: 'Hair care, grooming, shaving, and personal-use devices.',
      ar: 'عناية بالشعر، تجهيز، حلاقة، وأجهزة استخدام شخصي.',
    },
    'health-care': {
      en: 'Home health devices including scales, massagers, and monitors.',
      ar: 'أجهزة صحية منزلية تشمل الموازين، المسّاج، وأجهزة القياس.',
    },
    'spare-parts': {
      en: 'Replacement parts and accessories for supported appliances.',
      ar: 'قطع غيار وإكسسوارات للأجهزة المدعومة.',
    },
  };
  const row = copy[slug];
  if (!row) return null;
  return ar ? row.ar : row.en;
}

export interface InitialCatalog {
  /** Slim catalogue rows read on the server (cached); null when the server could not read the catalogue. */
  initialItems: Record<string, unknown>[] | null;
  initialCategories: Record<string, unknown>[] | null;
}

function ProductsContent({ initialItems, initialCategories }: InitialCatalog) {
  const { language, t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') ?? 'all';
  const qParamFromUrl = searchParams.get('q') ?? '';
  const searchQuery = useMemo(() => collapseSearchWhitespace(qParamFromUrl), [qParamFromUrl]);
  const normalizedSearchQuery = useMemo(() => normalizeSearchText(searchQuery), [searchQuery]);
  const hasActiveTextSearch = normalizedSearchQuery.length > 0;
  const urlChildSlug = searchParams.get('child') ?? 'all';
  // Slim catalogue index (all visible). Seeded from the server so the first HTML already contains the cards.
  const [products, setProducts] = useState<Product[]>(() =>
    initialItems ? initialItems.map((row) => sanitizeProductForPublic(normalizeProduct(row))) : [],
  );
  const [gridProducts, setGridProducts] = useState<Product[]>([]); // full data for current page
  const [searchedKey, setSearchedKey] = useState('');
  /** True when the card/search request itself failed (never shown as an empty result). */
  const [gridError, setGridError] = useState(false);
  const [gridAttempt, setGridAttempt] = useState(0);
  const [remoteSearchLoading, setRemoteSearchLoading] = useState(false);
  const [searchResultTotal, setSearchResultTotal] = useState(0);
  const [searchRecommendations, setSearchRecommendations] = useState<Product[]>([]);
  const [searchClosestMatches, setSearchClosestMatches] = useState(false);
  const [categories, setCategories] = useState<Category[]>(() =>
    initialCategories ? initialCategories.map((row) => normalizeCategory(row)) : [],
  );
  const [productsLoading, setProductsLoading] = useState(!initialItems);
  const [fetchError, setFetchError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [totalActiveProducts, setTotalActiveProducts] = useState(initialItems?.length ?? 0);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'newest' | 'discount'>('featured');
  const [priceBand, setPriceBand] = useState<'all' | 'under-2000' | '2000-10000' | 'over-10000'>('all');
  const [stockOnly, setStockOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [categoriesOpen, setCategoriesOpen] = useState(true);
  const [brandsOpen, setBrandsOpen] = useState(true);
  const [priceOpen, setPriceOpen] = useState(true);
  const [desktopGridCols, setDesktopGridCols] = useState<4 | 5 | 6>(5);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [filterPortalReady, setFilterPortalReady] = useState(false);
  const childFilterSlug = urlChildSlug;
  const [gridPage, setGridPage] = useState(1);
  // 12 per page on every screen size (divides evenly into 2, 3 and 4 columns).
  const GRID_PAGE_SIZE = 12;

  useEffect(() => {
    const raw = searchParams.get('q');
    if (raw == null || raw === '') return;
    const collapsed = collapseSearchWhitespace(raw);
    if (collapsed === raw) return;
    const p = new URLSearchParams(searchParams.toString());
    if (collapsed.length) p.set('q', collapsed);
    else p.delete('q');
    const qs = p.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [router, searchParams]);

  const resolveCategoryParam = useCallback((param: string) => {
    const normalized = param.trim().toLowerCase();
    if (!normalized || normalized === 'all' || normalized === 'offers') return normalized || 'all';
    if (STOREFRONT_PARENT_NAV.some((d) => d.slug === normalized)) return normalized;
    const exact = categories.find((category) => category.slug.toLowerCase() === normalized);
    if (exact) return exact.slug;
    const byName = categories.find((category) => (
      category.name.toLowerCase() === normalized || category.nameAr.toLowerCase() === normalized
    ));
    return byName?.slug ?? param;
  }, [categories]);

  function parentLabelForSlug(slug: string): string {
    return PARENT_SLUG_TO_LABEL[slug as keyof typeof PARENT_SLUG_TO_LABEL] ?? '';
  }

  function childLabelForSlug(parentSlug: string, childSlug: string): string {
    return RETAIL_CHILD_CHIPS[parentSlug]?.find((chip) => chip.slug === childSlug)?.labelEn ?? '';
  }

  /** Parent shelf + legacy offers slug (offers checkbox lives separately in filters). */
  const productMatchesParentSelection = useCallback((product: Product, slug: string): boolean => {
    if (slug === 'all') return true;
    if (slug === 'offers') return !!product.isOnSale;
    const mapped = normalizeUiProductShapeFromProduct(product);
    const parentLabel = parentLabelForSlug(slug);
    if (!parentLabel) return false;
    if (mapped.categoryParent) return mapped.categoryParent === parentLabel;
    return productMatchesRetailShelf(product, slug, 'all');
  }, []);

  const productMatchesChildSelection = useCallback((product: Product, parentSlug: string, childSlug: string): boolean => {
    if (!childSlug || childSlug === 'all') return productMatchesParentSelection(product, parentSlug);
    const mapped = normalizeUiProductShapeFromProduct(product);
    const parentLabel = parentLabelForSlug(parentSlug);
    const childLabel = childLabelForSlug(parentSlug, childSlug);
    if (mapped.categoryParent && parentLabel && childLabel) {
      return mapped.categoryParent === parentLabel && (mapped.category === childLabel || mapped.subcategory === childLabel);
    }
    return productMatchesRetailShelf(product, parentSlug, childSlug);
  }, [productMatchesParentSelection]);

  const patchProductsQuery = useCallback((next: { category?: string; child?: string | null }) => {
    const currentCategory = searchParams.get('category') ?? 'all';
    const nextCategory = next.category ?? currentCategory;
    const categoryChanged = next.category !== undefined && nextCategory !== currentCategory;
    const p = new URLSearchParams(searchParams.toString());
    if (next.category === 'all') {
      p.delete('category');
    } else if (next.category !== undefined) {
      p.set('category', next.category);
    }
    if (next.child === undefined) {
      /* keep current */
    } else if (!next.child || next.child === 'all') {
      p.delete('child');
    } else {
      p.set('child', next.child);
    }
    if (categoryChanged) {
      p.delete('brand');
      setBrandFilter('all');
      setPriceBand('all');
      setStockOnly(false);
      setOffersOnly(false);
    }
    p.delete('page');
    const qs = p.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [router, searchParams]);

  /** Keep `brand` query readable (display label); filter state uses normalized key. */
  const syncBrandSearchParams = useCallback((normKey: string, displayForKey: string) => {
    const p = new URLSearchParams(searchParams.toString());
    p.delete('page');
    if (normKey === 'all') p.delete('brand');
    else if (displayForKey.trim()) p.set('brand', displayForKey.trim());
    const qs = p.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [router, searchParams]);

  // Set by the pagination arrows; the scroll to the top happens once the new page has rendered (not before navigating).
  const scrollTopAfterPageChange = useRef(false);
  const resultsTopRef = useRef<HTMLElement | null>(null);

  const syncPageSearchParams = useCallback((page: number) => {
    const p = new URLSearchParams(searchParams.toString());
    if (page <= 1) p.delete('page');
    else p.set('page', String(page));
    const qs = p.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [router, searchParams]);

  const fetchCatalogIndex = useCallback(async (): Promise<Product[]> => {
    const items = await getCatalogIndexRaw();
    return items.map((row) => sanitizeProductForPublic(normalizeProduct(row)));
  }, []);

  useEffect(() => {
    setFilterPortalReady(true);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!filterSheetOpen) {
      document.body.style.removeProperty('overflow');
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.removeProperty('overflow');
    };
  }, [filterSheetOpen]);

  useEffect(() => {
    // Server already supplied catalogue + categories: nothing to fetch until the visitor presses "Try again".
    if (initialItems && initialCategories && loadAttempt === 0) return;
    let active = true;

    async function loadProductsPage() {
      setProductsLoading(true);
      setFetchError('');

      const [catalogResult, categoriesResult] = await Promise.all([
        fetchCatalogIndex().then((items) => ({ items, error: null })).catch((e: unknown) => ({
          items: null,
          error: e instanceof Error ? e.message : 'Failed to load products',
        })),
        getActiveCategoryRows(),
      ]);

      if (!active) return;

      if (catalogResult.error || !catalogResult.items) {
        setFetchError('unavailable');
        setProducts([]);
      } else {
        setProducts(catalogResult.items);
        setTotalActiveProducts(catalogResult.items.length);
        seedDepartmentAvailability(catalogResult.items);
      }

      if (categoriesResult.error) {
        setCategories([]);
      } else {
        setCategories((categoriesResult.data ?? []).map((row) => normalizeCategory(row)));
      }

      setProductsLoading(false);
    }

    if (loadAttempt > 0) invalidateCatalogIndex();
    void loadProductsPage();
    return () => { active = false; };
  }, [fetchCatalogIndex, loadAttempt, initialItems, initialCategories]);

  useEffect(() => {
    const rawCat = searchParams.get('category') ?? 'all';
    setSelectedCategory(resolveCategoryParam(rawCat));
  }, [searchParams, categories, resolveCategoryParam]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('products_grid_cols');
    if (saved === '4' || saved === '5' || saved === '6') {
      setDesktopGridCols(Number(saved) as 4 | 5 | 6);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('products_grid_cols', String(desktopGridCols));
  }, [desktopGridCols]);

  const subMap = useMemo(() => {
    const m = new Map<string, Category[]>();
    categories.filter((c) => c.parentSlug).forEach((c) => {
      const list = m.get(c.parentSlug!) ?? [];
      list.push(c);
      m.set(c.parentSlug!, list);
    });
    return m;
  }, [categories]);

  /** Scoped catalog for brand counts — matches category + child; ignores brand/offers checkbox/price. */
  const brandScopedProducts = useMemo(() => {
    let list = [...products];
    if (selectedCategory !== 'all' && selectedCategory !== 'offers') {
      list = list.filter((p) => productMatchesParentSelection(p, selectedCategory));
    } else if (selectedCategory === 'offers') {
      list = list.filter((p) => p.isOnSale);
    }
    if (
      childFilterSlug !== 'all'
      && selectedCategory !== 'all'
      && selectedCategory !== 'offers'
    ) {
      list = list.filter((p) => productMatchesChildSelection(p, selectedCategory, childFilterSlug));
    }
    return list;
  }, [products, selectedCategory, childFilterSlug, productMatchesParentSelection, productMatchesChildSelection]);

  /** Only brands present in scoped set; counts > 0 only */
  const brandOptions = useMemo(() => {
    const m = new Map<string, { display: string; count: number }>();
    brandScopedProducts.forEach((p) => {
      const raw = storefrontBrandDisplay(p.brand);
      if (!raw) return;
      const key = normalizeBrandFilterKey(raw);
      const cur = m.get(key);
      if (cur) cur.count += 1;
      else m.set(key, { display: raw, count: 1 });
    });
    return Array.from(m.entries())
      .map(([normKey, { display, count }]) => ({ normKey, display, count }))
      .filter(({ count, display }) => count > 0 && !isJunkBrandLabel(display))
      .sort((a, b) => a.display.localeCompare(b.display));
  }, [brandScopedProducts]);

  const brandFilterLabel = useMemo(() => {
    if (brandFilter === 'all') return '';
    return brandOptions.find((o) => o.normKey === brandFilter)?.display ?? brandFilter;
  }, [brandFilter, brandOptions]);

  useEffect(() => {
    const raw = searchParams.get('brand')?.trim();
    if (!raw || products.length === 0) return;
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      decoded = raw;
    }
    const tgt = normalizeBrandFilterKey(decoded);
    for (const p of products) {
      const disp = storefrontBrandDisplay(p.brand);
      if (!disp) continue;
      if (normalizeBrandFilterKey(disp) === tgt) {
        setBrandFilter(tgt);
        break;
      }
    }
  }, [searchParams, products]);

  useEffect(() => {
    if (brandFilter === 'all') return;
    if (brandOptions.some((option) => option.normKey === brandFilter)) return;
    setBrandFilter('all');
    if (searchParams.get('brand')?.trim()) {
      const p = new URLSearchParams(searchParams.toString());
      p.delete('brand');
      p.delete('page');
      const qs = p.toString();
      router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
    }
  }, [brandFilter, brandOptions, router, searchParams]);

  const suggestions = useMemo(
    () =>
      hasActiveTextSearch
        ? getSearchSuggestions(searchQuery, products, categories)
        : { productSuggestions: [], categorySuggestions: [] },
    [categories, hasActiveTextSearch, products, searchQuery],
  );

  const searchCorrection = useMemo(
    () => (hasActiveTextSearch ? getSearchQueryCorrection(searchQuery) : null),
    [hasActiveTextSearch, searchQuery],
  );

  const filtered = useMemo(() => {
    /* Text search ranking + pagination handled by `/api/storefront/product-search` to avoid shipping the full catalog for matching. */
    if (hasActiveTextSearch && normalizedSearchQuery.length > 0) {
      return [] as Product[];
    }

    let list = [...products];
    if (selectedCategory !== 'all') {
      if (selectedCategory === 'offers') list = list.filter((p) => p.isOnSale);
      else list = list.filter((p) => productMatchesParentSelection(p, selectedCategory));
    }

    if (
      childFilterSlug !== 'all'
      && selectedCategory !== 'all'
      && selectedCategory !== 'offers'
    ) {
      list = list.filter((p) => productMatchesChildSelection(p, selectedCategory, childFilterSlug));
    }

    if (offersOnly) list = list.filter((p) => p.isOnSale);
    if (stockOnly) list = list.filter((p) => p.inStock || p.stockCount > 0);
    if (priceBand === 'under-2000') list = list.filter((p) => p.priceEGP > 0 && p.priceEGP < 2000);
    if (priceBand === '2000-10000') list = list.filter((p) => p.priceEGP >= 2000 && p.priceEGP <= 10000);
    if (priceBand === 'over-10000') list = list.filter((p) => p.priceEGP > 10000);
    if (brandFilter !== 'all') {
      list = list.filter((p) => normalizeBrandFilterKey(storefrontBrandDisplay(p.brand)) === brandFilter);
    }

    /* When browsing without text search keep manual sort presets */
    if (!hasActiveTextSearch) {
      if (sortBy === 'price-asc') list.sort((a, b) => (a.price > 0 ? a.price : Infinity) - (b.price > 0 ? b.price : Infinity) || 0);
      if (sortBy === 'price-desc') list.sort((a, b) => (b.price > 0 ? b.price : -1) - (a.price > 0 ? a.price : -1));
      if (sortBy === 'newest') list.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      if (sortBy === 'discount') list.sort((a, b) => b.discountPercent - a.discountPercent);
      if (sortBy === 'featured') {
        list.sort((a, b) => {
          const aDeal = a.discountPercent > 0 ? 1 : 0;
          const bDeal = b.discountPercent > 0 ? 1 : 0;
          if (bDeal !== aDeal) return bDeal - aDeal;
          const bySmart = smartSortProducts(a, b);
          if (bySmart !== 0) return bySmart;
          return a.id.localeCompare(b.id);
        });
      }
    }

    return list;
  }, [
    childFilterSlug,
    hasActiveTextSearch,
    normalizedSearchQuery,
    offersOnly,
    priceBand,
    brandFilter,
    productMatchesParentSelection,
    productMatchesChildSelection,
    products,
    selectedCategory,
    sortBy,
    stockOnly,
  ]);

  const urlPageToken = searchParams.get('page') ?? '';
  useEffect(() => {
    const parsed = Number.parseInt(urlPageToken || '1', 10);
    const next = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
    setGridPage(next);
  }, [urlPageToken]);

  const catalogHydratedOnce = useRef(false);
  const lastPagingResetKey = useRef('');
  const pagingResetKey = useMemo(
    () => [
      selectedCategory,
      searchQuery,
      priceBand,
      stockOnly ? 'stock' : '',
      offersOnly ? 'offers' : '',
      brandFilter,
      childFilterSlug,
      sortBy,
      GRID_PAGE_SIZE,
    ].join('|'),
    [selectedCategory, searchQuery, priceBand, stockOnly, offersOnly, brandFilter, childFilterSlug, sortBy, GRID_PAGE_SIZE],
  );
  useEffect(() => {
    if (productsLoading) return;
    if (!catalogHydratedOnce.current) {
      catalogHydratedOnce.current = true;
      lastPagingResetKey.current = pagingResetKey;
      return;
    }
    if (lastPagingResetKey.current === pagingResetKey) return;
    lastPagingResetKey.current = pagingResetKey;
    setGridPage(1);
    const p = new URLSearchParams(searchParams.toString());
    if (!p.has('page')) return;
    p.delete('page');
    const qs = p.toString();
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false });
  }, [
    pagingResetKey,
    router,
    searchParams,
    productsLoading,
  ]);

  const searchKey = useMemo(
    () => JSON.stringify([searchQuery.trim(), gridPage, GRID_PAGE_SIZE, selectedCategory, childFilterSlug, brandFilter, priceBand, stockOnly, offersOnly, gridAttempt]),
    [searchQuery, gridPage, GRID_PAGE_SIZE, selectedCategory, childFilterSlug, brandFilter, priceBand, stockOnly, offersOnly, gridAttempt],
  );

  // Remote text search — server-ranked, paginated (no client full-catalog match pass).
  useEffect(() => {
    if (!hasActiveTextSearch || !normalizedSearchQuery.length) {
      setSearchRecommendations([]);
      setSearchClosestMatches(false);
      return;
    }
    let cancelled = false;
    setRemoteSearchLoading(true);
    setGridError(false);
    const params = new URLSearchParams();
    params.set('q', searchQuery.trim());
    params.set('page', String(gridPage));
    params.set('pageSize', String(GRID_PAGE_SIZE));
    params.set('category', selectedCategory);
    params.set('child', childFilterSlug);
    params.set('brandKey', brandFilter);
    params.set('priceBand', priceBand);
    if (stockOnly) params.set('stockOnly', '1');
    if (offersOnly) params.set('offersOnly', '1');

    fetch(`/api/storefront/product-search?${params.toString()}`, { cache: 'no-store' })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          rows?: Record<string, unknown>[];
          recommendations?: Record<string, unknown>[];
          total?: number;
          closestMatches?: boolean;
        };
        if (cancelled) return;
        if (!res.ok || !body?.ok || !Array.isArray(body.rows)) {
          setGridProducts([]);
          setSearchResultTotal(0);
          setSearchRecommendations([]);
          setSearchClosestMatches(false);
          setGridError(true);
          return;
        }
        setGridProducts(body.rows.map((row) => sanitizeProductForPublic(normalizeProduct(row))));
        setSearchResultTotal(typeof body.total === 'number' ? body.total : body.rows.length);
        const rec = Array.isArray(body.recommendations) ? body.recommendations : [];
        setSearchRecommendations(rec.map((row) => sanitizeProductForPublic(normalizeProduct(row))).slice(0, 8));
        setSearchClosestMatches(Boolean(body.closestMatches) || (typeof body.total === 'number' && body.total > 0 && body.total < 6));
      })
      .catch(() => {
        if (!cancelled) {
          setGridProducts([]);
          setSearchResultTotal(0);
          setSearchRecommendations([]);
          setSearchClosestMatches(false);
          setGridError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRemoteSearchLoading(false);
          setSearchedKey(searchKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    hasActiveTextSearch,
    normalizedSearchQuery,
    searchQuery,
    gridPage,
    GRID_PAGE_SIZE,
    selectedCategory,
    childFilterSlug,
    brandFilter,
    priceBand,
    stockOnly,
    offersOnly,
    gridAttempt,
    searchKey,
  ]);

  /* Browse mode renders cards straight from the loaded catalogue index (it already carries name, price,
     brand, images and stock), so there is no second "card payload" request or empty-grid frame. */
  const browseProducts = useMemo(() => {
    if (hasActiveTextSearch) return [];
    const totalPages = Math.max(1, Math.ceil(filtered.length / GRID_PAGE_SIZE));
    const safePage = Math.min(gridPage, totalPages);
    return filtered.slice((safePage - 1) * GRID_PAGE_SIZE, safePage * GRID_PAGE_SIZE);
  }, [filtered, gridPage, GRID_PAGE_SIZE, hasActiveTextSearch]);
  const visibleProducts = hasActiveTextSearch ? gridProducts : browseProducts;
  /* True from the moment the query changes until its response lands (avoids a "no results" flash). */
  const searchPending = hasActiveTextSearch && (remoteSearchLoading || searchedKey !== searchKey);

  const ar = language === 'ar';
  const activeCategory = categories.find((c) => c.slug === selectedCategory);
  const listLengthForPaging = hasActiveTextSearch && normalizedSearchQuery.length > 0 ? searchResultTotal : filtered.length;
  const totalGridPages = Math.max(1, Math.ceil(listLengthForPaging / GRID_PAGE_SIZE));
  const effectiveGridPage = Math.min(gridPage, totalGridPages);

  // After a pagination click, open the new page at the top once its products have rendered (search pages wait for the response).
  useEffect(() => {
    if (!scrollTopAfterPageChange.current || searchPending) return;
    scrollTopAfterPageChange.current = false;
    window.requestAnimationFrame(() => {
      // Top of the results (heading), just below the sticky site header.
      const el = resultsTopRef.current;
      const header = document.querySelector('header');
      const offset = header && ['sticky', 'fixed'].includes(getComputedStyle(header).position) ? header.getBoundingClientRect().height : 0;
      const top = el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset - 12) : 0;
      window.scrollTo({ top, behavior: 'auto' });
    });
  }, [visibleProducts, effectiveGridPage, searchPending]);
  const retailDeptNav = STOREFRONT_PARENT_NAV.find((d) => d.slug === selectedCategory);
  const parentGuideLine =
    !hasActiveTextSearch
    && retailDeptNav
    && selectedCategory !== 'offers'
    && selectedCategory !== 'all'
      ? retailParentGuide(retailDeptNav.slug, ar)
      : null;
  const activeCatLabel = selectedCategory === 'all'
    ? t('products')
    : selectedCategory === 'offers'
      ? t('offers')
      : activeCategory
        ? (ar ? activeCategory.nameAr : activeCategory.name)
        : retailDeptNav
          ? (ar ? retailDeptNav.labelAr : retailDeptNav.labelEn)
          : t('products');
  const activeChildChip = childFilterSlug !== 'all'
    ? RETAIL_CHILD_CHIPS[selectedCategory]?.find((c) => c.slug === childFilterSlug)
    : undefined;
  const hasSuggestions = suggestions.productSuggestions.length > 0 || suggestions.categorySuggestions.length > 0;

  function productGridCountLine(): string {
    if (hasActiveTextSearch) {
      return ar
        ? `${searchResultTotal} ${searchResultTotal === 1 ? 'نتيجة' : 'نتائج'} للبحث "${searchQuery}" (${totalActiveProducts} منتج نشط في المتجر)`
        : `${searchResultTotal} ${searchResultTotal === 1 ? 'result' : 'results'} for "${searchQuery}" (${totalActiveProducts} active in store)`;
    }
    if (activeChildChip) {
      return ar
        ? `${productCountPhrase(filtered.length, 'ar')} في «${activeChildChip.labelAr}»`
        : `${productCountPhrase(filtered.length, 'en')} in ${activeChildChip.labelEn}`;
    }
    if (selectedCategory !== 'all' && selectedCategory !== 'offers') {
      return ar
        ? `${productCountPhrase(filtered.length, 'ar')} في ${activeCatLabel}`
        : `${productCountPhrase(filtered.length, 'en')} in ${activeCatLabel}`;
    }
    if (filtered.length === totalActiveProducts) return productCountPhrase(filtered.length, ar ? 'ar' : 'en');
    return ar
      ? `عرض ${filtered.length} من ${totalActiveProducts} منتجًا`
      : `Showing ${filtered.length} of ${totalActiveProducts} products`;
  }

  function clearFilters() {
    setPriceBand('all');
    setStockOnly(false);
    setOffersOnly(false);
    setBrandFilter('all');
    router.replace(
      hasActiveTextSearch ? `/products?q=${encodeURIComponent(searchQuery)}` : '/products',
      { scroll: false },
    );
  }

  function clearSearchQuery() {
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete('q');
    const qs = sp.toString();
    router.replace(qs ? `/products?${qs}` : '/products');
  }

  const retailChildChips = useMemo(() => {
    if (selectedCategory === 'all' || selectedCategory === 'offers' || hasActiveTextSearch) return [];
    const defs = RETAIL_CHILD_CHIPS[selectedCategory];
    if (!defs?.length) return [];
    return defs.filter((chip) => products.some((p) => productMatchesChildSelection(p, selectedCategory, chip.slug)));
  }, [hasActiveTextSearch, products, selectedCategory, productMatchesChildSelection]);

  const authorityDept = useMemo(() => {
    if (selectedCategory === 'all' || selectedCategory === 'offers' || hasActiveTextSearch) return null;
    return resolveRetailDepartment(selectedCategory, categories, subMap);
  }, [categories, hasActiveTextSearch, selectedCategory, subMap]);

  const offersCountSidebar = useMemo(() => products.filter((p) => p.isOnSale).length, [products]);

  const parentTotals = useMemo(() => {
    const base: Record<string, number> = {};
    STOREFRONT_PARENT_NAV.forEach((d) => {
      base[d.slug] = products.reduce((acc, p) => acc + (productMatchesParentSelection(p, d.slug) ? 1 : 0), 0);
    });
    return base;
  }, [products, productMatchesParentSelection]);

  const childTotals = useMemo(() => {
    const m = new Map<string, number>();
    STOREFRONT_PARENT_NAV.forEach((dept) => {
      const chips = RETAIL_CHILD_CHIPS[dept.slug];
      chips?.forEach((chip) => {
        let n = 0;
        for (const p of products) {
          if (productMatchesChildSelection(p, dept.slug, chip.slug)) n += 1;
        }
        m.set(`${dept.slug}|${chip.slug}`, n);
      });
    });
    return m;
  }, [products, productMatchesChildSelection]);

  function countFor(slug: string) {
    if (slug === 'all') return products.length;
    if (slug === 'offers') return offersCountSidebar;
    return parentTotals[slug] ?? 0;
  }

  function countForChild(parentSlug: string, childSlug: string) {
    return childTotals.get(`${parentSlug}|${childSlug}`) ?? 0;
  }

  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    const normalizedUiShape = products.map((product) => normalizeUiProductShapeFromProduct(product));
    const parentCounts = STOREFRONT_PARENT_NAV.map((dept) => {
      const parentLabel = parentLabelForSlug(dept.slug);
      return {
        parent: dept.labelEn,
        count: normalizedUiShape.filter((productShape) => productShape.categoryParent === parentLabel).length,
      };
    });
    if (parentCounts.every((item) => item.count === 0) && products.length > 0) {
      const distribution: Record<string, number> = {};
      normalizedUiShape.forEach((productShape) => {
        const key = productShape.categoryParent || '(missing)';
        distribution[key] = (distribution[key] ?? 0) + 1;
      });
      console.warn('productsSidebarParentDistribution', distribution);
    }
  }, [products]);

  const FilterPanel = (
    <div className="card divide-y divide-gray-100 lg:sticky lg:top-28">
      {/* Category tree */}
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" onClick={() => setCategoriesOpen((v) => !v)} className="flex items-center gap-1 text-[13px] font-bold text-gray-900">
            <span>{ar ? 'القسم' : 'Category'}</span>
            <ChevronDown size={13} className={`text-gray-400 transition-transform ${categoriesOpen ? '' : '-rotate-90'}`} />
          </button>
          <SlidersHorizontal size={13} className="text-gray-400" />
        </div>
        {categoriesOpen && (
        <div className="space-y-0.5">
          {/* All */}
          <button
            type="button"
            onClick={() => patchProductsQuery({ category: 'all', child: 'all' })}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${selectedCategory === 'all' ? 'bg-store-navy font-bold text-white' : 'font-semibold text-gray-700 hover:bg-ivory-100'}`}
          >
            <span>{t('products')}</span>
            <span className={selectedCategory === 'all' ? 'text-white/70 text-xs' : 'text-gray-500 text-xs'}>{products.length}</span>
          </button>

          {STOREFRONT_PARENT_NAV.map((dept) => {
            const active = selectedCategory === dept.slug;
            const children = active ? retailChildChips : [];
            /* Hide departments with no products once the catalogue has loaded (keep the active one). */
            if (!productsLoading && !fetchError && !active && countFor(dept.slug) === 0) return null;
            return (
              <div key={dept.slug}>
                <button
                  type="button"
                  onClick={() => patchProductsQuery({ category: dept.slug, child: 'all' })}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${active ? 'bg-store-navy font-bold text-white' : 'font-semibold text-gray-700 hover:bg-ivory-100'}`}
                >
                  <span className="text-start">{ar ? dept.labelAr : dept.labelEn}</span>
                  <span className={active ? 'text-white/70 text-xs' : 'text-gray-500 text-xs'}>{countFor(dept.slug)}</span>
                </button>
                {active && children.length > 0 && (
                  <div className="my-1 ms-3 space-y-1 border-s border-store-divider ps-2">
                    <button
                      type="button"
                      onClick={() => patchProductsQuery({ category: dept.slug, child: 'all' })}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${childFilterSlug === 'all' ? 'bg-ivory-100 text-store-navy' : 'text-store-muted hover:bg-ivory-50 hover:text-store-navy'}`}
                    >
                      <span>{ar ? 'كل الأنواع' : 'All types'}</span>
                      <span>{countFor(dept.slug)}</span>
                    </button>
                    {children.map((chip) => {
                      const childCount = countForChild(dept.slug, chip.slug);
                      return (
                        <button
                          key={chip.slug}
                          type="button"
                          onClick={() => patchProductsQuery({ category: dept.slug, child: chip.slug })}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold transition ${childFilterSlug === chip.slug ? 'bg-store-wood text-white' : 'text-store-muted hover:bg-ivory-50 hover:text-store-navy'}`}
                        >
                          <span className="min-w-0 truncate">{ar ? chip.labelAr : chip.labelEn}</span>
                          <span className="shrink-0">{childCount}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Brand filter */}
      {brandOptions.length > 0 && (
        <div className="p-4">
          <button type="button" onClick={() => setBrandsOpen((v) => !v)} className="mb-2 flex items-center gap-1 text-[13px] font-bold text-store-navy">
            <span>{ar ? 'الماركة' : 'Brand'}</span>
            <ChevronDown size={13} className={`text-gray-400 transition-transform ${brandsOpen ? '' : '-rotate-90'}`} />
          </button>
          {brandsOpen && (
          <div className="max-h-52 space-y-1 overflow-y-auto pe-0.5">
            <button
              type="button"
              onClick={() => {
                setBrandFilter('all');
                syncBrandSearchParams('all', '');
              }}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                brandFilter === 'all'
                  ? 'border-store-navy bg-store-navy text-white'
                  : 'border-store-divider bg-white text-store-ink hover:border-store-wood/50'
              }`}
            >
              <span>{ar ? 'كل الماركات' : 'All brands'}</span>
              <span className={brandFilter === 'all' ? 'text-white/80' : 'text-store-muted'}>{brandScopedProducts.length}</span>
            </button>
            {brandOptions.filter(({ count }) => count > 0).map(({ normKey, display, count }) => (
              <button
                key={normKey}
                type="button"
                onClick={() => {
                  setBrandFilter(normKey);
                  syncBrandSearchParams(normKey, display);
                }}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                  brandFilter === normKey
                    ? 'border-store-navy bg-store-navy text-white'
                    : 'border-store-divider bg-ivory-50 text-store-ink hover:border-store-wood/50'
                }`}
              >
                <span className="truncate">{display}</span>
                <span className={brandFilter === normKey ? 'shrink-0 text-white/80' : 'shrink-0 text-store-muted'}>{count}</span>
              </button>
            ))}
          </div>
          )}
        </div>
      )}

      {/* Price range */}
      <div className="p-4">
        <button type="button" onClick={() => setPriceOpen((v) => !v)} className="mb-2 flex items-center gap-1 text-[13px] font-bold text-store-navy">
          <span>{ar ? 'نطاق السعر' : 'Price range'}</span>
          <ChevronDown size={13} className={`text-gray-400 transition-transform ${priceOpen ? '' : '-rotate-90'}`} />
        </button>
        {priceOpen && (
        <>
        <select aria-label={ar ? 'نطاق السعر' : 'Price range'} value={priceBand} onChange={(e) => setPriceBand(e.target.value as typeof priceBand)} className="input-base py-2 text-sm">
          <option value="all">{ar ? 'جميع الأسعار' : 'All prices'}</option>
          <option value="under-2000">{ar ? 'أقل من 2,000 ج.م' : 'Under 2,000 EGP'}</option>
          <option value="2000-10000">{ar ? '2,000 - 10,000 ج.م' : '2,000 - 10,000 EGP'}</option>
          <option value="over-10000">{ar ? 'أكثر من 10,000 ج.م' : 'Over 10,000 EGP'}</option>
        </select>

        <div className="mt-3 space-y-2.5">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={stockOnly} onChange={(e) => setStockOnly(e.target.checked)} className="accent-store-navy rounded" />
            {ar ? 'المتوفر فقط' : 'In stock only'}
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={offersOnly} onChange={(e) => setOffersOnly(e.target.checked)} className="accent-store-navy rounded" />
            {ar ? 'العروض فقط' : 'Offers only'}
          </label>
        </div>

        {(selectedCategory !== 'all' || priceBand !== 'all' || stockOnly || offersOnly || brandFilter !== 'all' || childFilterSlug !== 'all') && (
          <button onClick={clearFilters} className="btn-ghost mt-4 w-full justify-center py-2 text-xs text-gray-500">
            <X size={13} /> {ar ? 'مسح الفلاتر' : 'Clear filters'}
          </button>
        )}
        </>
        )}
      </div>
    </div>
  );

  return (
    <>
    <div className="animate-soft-fade overflow-x-hidden bg-store-ivory py-8 md:py-10">
      <div className="container-main">
        <nav className="mb-5 flex items-center gap-1.5 text-[13px] text-gray-500" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={13} className="rtl:rotate-180" aria-hidden />
          <span className="font-semibold text-gray-800" aria-current="page">{hasActiveTextSearch ? (ar ? 'البحث' : 'Search') : activeCatLabel}</span>
        </nav>

        {/* Mobile filter bar — opens bottom sheet */}
        <div className="mb-4 flex items-center justify-between gap-2 lg:hidden">
          <button type="button" onClick={() => setFilterSheetOpen(true)} aria-haspopup="dialog" aria-expanded={filterSheetOpen} className="btn-outline min-h-11 flex-1 px-3 py-2 text-sm">
            <SlidersHorizontal size={16} aria-hidden /> {ar ? 'تصفية وترتيب' : 'Filters & sort'}
          </button>
          <select aria-label={ar ? 'ترتيب حسب' : 'Sort by'} value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="input-base min-h-11 w-auto py-2 sm:text-sm">
            <option value="newest">{ar ? 'الأحدث' : 'Newest'}</option>
            <option value="price-asc">{ar ? 'السعر: الأقل' : 'Price: Low to High'}</option>
            <option value="price-desc">{ar ? 'السعر: الأعلى' : 'Price: High to Low'}</option>
            <option value="discount">{ar ? 'أفضل العروض' : 'Best offers'}</option>
            <option value="featured">{ar ? 'مميزة' : 'Featured'}</option>
          </select>
        </div>

        <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
          <aside className="hidden lg:block">
            {FilterPanel}
          </aside>

          <section ref={resultsTopRef} className="min-w-0">
            {/* Heading + sort bar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-store-divider/60 pb-4 md:gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight text-store-navy md:text-[30px]">
                  {hasActiveTextSearch ? (ar ? 'نتائج البحث' : 'Search results') : activeCatLabel}
                </h1>
                {!hasActiveTextSearch && parentGuideLine ? (
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-store-ink">{parentGuideLine}</p>
                ) : null}
                {!hasActiveTextSearch && (
                  <>
                    {activeCategory && (ar ? activeCategory.descriptionAr : activeCategory.description)?.trim() && (
                      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-store-ink">
                        {ar ? activeCategory.descriptionAr : activeCategory.description}
                      </p>
                    )}
                    <p className="mt-2 max-w-2xl text-xs font-medium text-store-muted md:text-sm">
                      {ORDERING_ENABLED
                        ? (ar ? 'الأسعار بالجنيه المصري، والدفع عند الاستلام.' : 'Prices in EGP. Cash on delivery.')
                        : (ar ? 'الأسعار المتاحة بالجنيه المصري. الطلبات غير متاحة حاليًا.' : 'Available prices are in EGP. Ordering is currently unavailable.')}
                    </p>
                    {!activeCategory?.description?.trim() && !activeCategory?.descriptionAr?.trim() && selectedCategory === 'all' && (
                      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-store-muted">
                        {ar
                          ? 'تصفح حسب القسم أو استخدم الفلاتر والبحث.'
                          : 'Browse by department or use filters and search.'}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="hidden items-center gap-2 lg:flex">
                {(selectedCategory !== 'all' || hasActiveTextSearch || priceBand !== 'all' || stockOnly || offersOnly || brandFilter !== 'all') && (
                  <button type="button" onClick={clearFilters} className="btn-ghost text-xs text-gray-500">
                    <X size={13} /> {ar ? 'مسح' : 'Clear'}
                  </button>
                )}
                <select aria-label={ar ? 'ترتيب حسب' : 'Sort by'} value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="input-base w-auto py-2 text-sm">
                  <option value="newest">{ar ? 'الأحدث' : 'Newest'}</option>
                  <option value="price-asc">{ar ? 'السعر: الأقل' : 'Price: Low to High'}</option>
                  <option value="price-desc">{ar ? 'السعر: الأعلى' : 'Price: High to Low'}</option>
                  <option value="discount">{ar ? 'أفضل العروض' : 'Best offers'}</option>
                  <option value="featured">{ar ? 'مميزة' : 'Featured'}</option>
                </select>
                <div className="ms-2 hidden items-center gap-1 xl:flex">
                  {[4, 5, 6].map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() => setDesktopGridCols(cols as 4 | 5 | 6)}
                      className={`rounded-md border px-2 py-1 text-xs font-semibold ${desktopGridCols === cols ? 'border-store-navy bg-store-navy text-white' : 'border-store-divider bg-white text-store-navy hover:border-store-wood'}`}
                    >
                      {cols}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(authorityDept?.slug === 'spare-parts' || isSparePartsCategory(selectedCategory)) && !hasActiveTextSearch && (
              <div className="mb-4 max-w-3xl">
                <SupportBeforeBuy variant="compact" />
              </div>
            )}

            {retailChildChips.length > 0 && !hasActiveTextSearch && selectedCategory !== 'offers' && selectedCategory !== 'all' && (
              <div className="mb-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => patchProductsQuery({ category: selectedCategory, child: 'all' })}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${childFilterSlug === 'all' ? 'border-store-navy bg-store-navy text-white' : 'border-store-divider bg-white text-store-navy hover:border-store-wood'}`}
                >
                  {ar ? 'كل الأنواع' : 'All types'}
                </button>
                {retailChildChips.map((chip) => (
                  <button
                    key={chip.slug}
                    type="button"
                    onClick={() => patchProductsQuery({ category: selectedCategory, child: chip.slug })}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${childFilterSlug === chip.slug ? 'border-store-navy bg-store-navy text-white' : 'border-store-divider bg-white text-store-navy hover:border-store-wood'}`}
                  >
                    {ar ? chip.labelAr : chip.labelEn}
                  </button>
                ))}
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-store-divider/40 pb-3 text-start">
              <p className="text-sm font-semibold text-store-navy">
                {productGridCountLine()}
              </p>
            </div>

            {(selectedCategory !== 'all' ||
              priceBand !== 'all' ||
              brandFilter !== 'all' ||
              childFilterSlug !== 'all' ||
              stockOnly ||
              offersOnly ||
              hasActiveTextSearch) && (
              <div className="mb-4 flex flex-wrap gap-2 text-start">
                {selectedCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => patchProductsQuery({ category: 'all', child: 'all' })}
                    className="flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 hover:bg-brand-100"
                  >
                    {(ar ? 'القسم: ' : 'Category: ') + activeCatLabel} <X size={11} />
                  </button>
                )}
                {childFilterSlug !== 'all' && RETAIL_CHILD_CHIPS[selectedCategory] && (
                  <button
                    type="button"
                    onClick={() => patchProductsQuery({ category: selectedCategory, child: 'all' })}
                    className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
                  >
                    {(ar ? 'النوع: ' : 'Type: ')
                      + (() => {
                        const c = RETAIL_CHILD_CHIPS[selectedCategory]?.find((x) => x.slug === childFilterSlug);
                        return c ? (ar ? c.labelAr : c.labelEn) : childFilterSlug;
                      })()}{' '}
                    <X size={11} />
                  </button>
                )}
                {priceBand !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setPriceBand('all')}
                    className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
                  >
                    {(ar ? 'السعر: ' : 'Price: ') + labelPriceBand(priceBand, ar)} <X size={11} />
                  </button>
                )}
                {brandFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setBrandFilter('all');
                      syncBrandSearchParams('all', '');
                    }}
                    className="flex max-w-full items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
                  >
                    {(ar ? 'الماركة: ' : 'Brand: ') + brandFilterLabel} <X size={11} />
                  </button>
                )}
                {stockOnly && (
                  <button
                    type="button"
                    onClick={() => setStockOnly(false)}
                    className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
                  >
                    {ar ? 'متوفر فقط' : 'In stock only'} <X size={11} />
                  </button>
                )}
                {offersOnly && (
                  <button
                    type="button"
                    onClick={() => setOffersOnly(false)}
                    className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
                  >
                    {ar ? 'العروض فقط' : 'Offers only'} <X size={11} />
                  </button>
                )}
                {hasActiveTextSearch && (
                  <button type="button" onClick={() => clearSearchQuery()} className="flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">
                    {(ar ? 'بحث: ' : 'Search: ') + searchQuery} <X size={11} />
                  </button>
                )}
              </div>
            )}

            {/* Products grid */}
            {productsLoading && products.length === 0 ? (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-gray-200 bg-white p-3">
                    <div className="h-36 rounded-xl skeleton-shimmer md:h-44" />
                    <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                    <div className="mt-2 h-3 w-1/2 rounded skeleton-shimmer" />
                    <div className="mt-4 h-9 rounded-xl skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : fetchError ? (
              <ServiceState kind="unavailable" onRetry={() => setLoadAttempt((n) => n + 1)} />
            ) : gridError ? (
              <ServiceState kind="unavailable" onRetry={() => setGridAttempt((n) => n + 1)} />
            ) : (hasActiveTextSearch && normalizedSearchQuery.length > 0
              ? !searchPending && searchResultTotal === 0 && searchRecommendations.length === 0
              : filtered.length === 0) ? (
              <div className="card p-12 text-center">
                <PackageSearch size={44} className="mx-auto mb-4 text-gray-300" />
                <p className="font-bold text-gray-800">
                  {hasActiveTextSearch
                    ? (ar ? 'لا توجد نتائج مطابقة' : 'No results found')
                    : (ar ? 'لا توجد منتجات في هذا القسم' : 'No products in this category')}
                </p>
                {hasActiveTextSearch ? (
                  <p className="mx-auto mt-2 max-w-md text-sm text-store-muted">
                    {ar
                      ? 'تأكد من الكتابة أو جرّب اسم الماركة أو رقم الموديل.'
                      : 'Check the spelling, or try a brand name or model number.'}
                  </p>
                ) : null}
                {hasActiveTextSearch && hasSuggestions && (
                  <SearchSuggestions language={language} products={suggestions.productSuggestions} categories={suggestions.categorySuggestions} />
                )}
                {hasActiveTextSearch ? (
                  <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label={ar ? 'ماركات' : 'Brands'}>
                    {['Braun', 'Philips', "De'Longhi", 'Kenwood', 'Briva', 'BaByliss'].map((b) => (
                      <Link key={b} href={`/products?q=${encodeURIComponent(b)}`} className="rounded-full border border-store-divider bg-white px-3 py-1.5 text-xs font-semibold text-store-navy hover:border-store-navy/40">
                        {b}
                      </Link>
                    ))}
                  </div>
                ) : null}
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button onClick={clearFilters} className="btn-outline">{t('products')}</button>
                  <Link href="/offers" className="btn-primary">{ar ? 'العروض' : 'Offers'}</Link>
                </div>
              </div>
            ) : (
              <>
                {hasActiveTextSearch && searchCorrection ? (
                  <p className="mb-3 text-sm text-store-muted" role="note">
                    {ar ? searchCorrection.labelAr : searchCorrection.labelEn}
                  </p>
                ) : null}
                {hasActiveTextSearch && searchClosestMatches ? (
                  <p className="mb-3 text-sm font-semibold text-store-navy" role="note">
                    {ar ? 'عرض أقرب النتائج المطابقة' : 'Showing closest matches'}
                  </p>
                ) : null}
                {searchPending ? (
                  <div className="grid min-h-[100svh] grid-cols-2 content-start gap-2 md:grid-cols-3 md:gap-2.5 xl:grid-cols-4" aria-busy="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="rounded-xl border border-store-divider bg-white">
                        <div className="h-48 skeleton-shimmer md:h-52" />
                        <div className="space-y-2 p-3">
                          <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                          <div className="h-4 w-5/6 rounded skeleton-shimmer" />
                          <div className="h-6 w-1/3 rounded skeleton-shimmer" />
                          <div className="h-10 rounded-lg skeleton-shimmer" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                <div className={`grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-2.5 ${desktopGridCols === 4 ? 'xl:grid-cols-4' : desktopGridCols === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-6'}`}>
                  {visibleProducts.map((product, index) => (
                    <ProductCard key={product.id} product={product} compact imageLoading={index < 4 ? 'eager' : 'lazy'} imagePriority={index < 2} />
                  ))}
                </div>
                )}
                {hasActiveTextSearch && normalizedSearchQuery.length > 0 && searchRecommendations.length > 0 ? (
                  <div className="mt-9">
                    <p className="mb-3 text-sm font-bold text-store-navy">
                      {searchResultTotal === 0
                        ? (ar ? 'لا توجد نتيجة مطابقة — نعرض منتجات مشابهة' : 'No exact match — showing similar products')
                        : (ar ? 'اقتراحات قريبة من بحثك' : 'Close matches you might like')}
                    </p>
                    <div className={`grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-2.5 ${desktopGridCols === 4 ? 'xl:grid-cols-4' : desktopGridCols === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-6'}`}>
                      {searchRecommendations.map((product) => (
                        <ProductCard key={`rec-${product.id}`} product={product} compact imageLoading="lazy" />
                      ))}
                    </div>
                  </div>
                ) : null}
                <nav className="mt-8 flex flex-col items-center gap-2" aria-label={ar ? 'تصفح الصفحات' : 'Pagination'}>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(1, gridPage - 1);
                        scrollTopAfterPageChange.current = true;
                        setGridPage(next);
                        syncPageSearchParams(next);
                      }}
                      disabled={effectiveGridPage <= 1}
                      className={PAGER_BTN}
                      aria-label={ar ? 'الصفحة السابقة' : 'Previous page'}
                      title={ar ? 'الصفحة السابقة' : 'Previous page'}
                    >
                      <ChevronLeft size={18} className="rtl:rotate-180" aria-hidden />
                    </button>
                    <span className="min-w-[4.5rem] text-center text-sm font-semibold tabular-nums text-store-navy" aria-live="polite">
                      {effectiveGridPage} <span className="font-normal text-store-muted">/ {totalGridPages}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(totalGridPages, gridPage + 1);
                        scrollTopAfterPageChange.current = true;
                        setGridPage(next);
                        syncPageSearchParams(next);
                      }}
                      disabled={effectiveGridPage >= totalGridPages}
                      className={PAGER_BTN}
                      aria-label={ar ? 'الصفحة التالية' : 'Next page'}
                      title={ar ? 'الصفحة التالية' : 'Next page'}
                    >
                      <ChevronRight size={18} className="rtl:rotate-180" aria-hidden />
                    </button>
                  </div>
                  <p className="text-xs text-store-muted">
                    {listLengthForPaging === 0
                      ? (ar ? 'لا توجد منتجات' : 'Showing 0 of 0')
                      : ar
                        ? `عرض ${(effectiveGridPage - 1) * GRID_PAGE_SIZE + 1}–${Math.min(effectiveGridPage * GRID_PAGE_SIZE, listLengthForPaging)} من ${listLengthForPaging}`
                        : `Showing ${(effectiveGridPage - 1) * GRID_PAGE_SIZE + 1}–${Math.min(effectiveGridPage * GRID_PAGE_SIZE, listLengthForPaging)} of ${listLengthForPaging}`}
                  </p>
                </nav>
              </>
            )}
          </section>
        </div>
      </div>
    </div>

    {filterPortalReady && filterSheetOpen
      ? createPortal(
          <div
            className="fixed inset-0 z-[110] flex flex-col justify-end lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="products-filter-sheet-title"
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/50"
              aria-label={ar ? 'إغلاق التصفية' : 'Close filters'}
              onClick={() => setFilterSheetOpen(false)}
            />
            <div className="relative z-[1] mx-auto flex w-full max-w-screen-sm flex-col pointer-events-auto rounded-t-2xl border border-store-divider bg-white shadow-[0_-12px_48px_rgba(0,0,0,0.22)] pb-[max(env(safe-area-inset-bottom),0.75rem)] max-h-[min(90dvh,720px)] min-h-0">
              <div className="flex shrink-0 items-center justify-between border-b border-store-divider px-4 py-3">
                <span id="products-filter-sheet-title" className="font-display text-sm font-bold text-store-navy">
                  {ar ? 'الفلاتر والترتيب' : 'Filters & sort'}
                </span>
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(false)}
                  className="rounded-lg p-2 text-store-muted hover:bg-ivory-100"
                  aria-label={ar ? 'إغلاق' : 'Close'}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y">{FilterPanel}</div>
              <div className="shrink-0 border-t border-store-divider p-3">
                <button type="button" onClick={() => setFilterSheetOpen(false)} className="btn-primary w-full py-2.5">
                  {ar ? 'عرض النتائج' : 'View results'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null}
    </>
  );
}

function SearchSuggestions({ language, products, categories }: { language: string; products: Product[]; categories: Category[] }) {
  if (products.length === 0 && categories.length === 0) return null;
  const ar = language === 'ar';

  return (
    <div className="mb-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="mb-3 text-sm font-bold text-gray-900">{ar ? 'هل تقصد...' : 'Did you mean...'}</p>
      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <Link key={`cat-${c.id}`} href={`/products?category=${c.slug}`}
            className="rounded-full border border-gray-200 px-3 py-1 text-xs font-bold text-gray-700 hover:border-brand-200 hover:text-brand-700">
            {ar ? c.nameAr : c.name}
          </Link>
        ))}
        {products.map((p) => (
          <Link key={`p-${p.id}`} href={`/products/${p.id}`}
            className="rounded-full border border-gray-200 px-3 py-1 text-xs font-bold text-gray-700 hover:border-brand-200 hover:text-brand-700">
            {ar && p.nameAr ? p.nameAr : p.name}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Mirrors the listing layout so the swap to real content does not shift the footer (CLS). */
function ProductsPageFallback() {
  return (
    <div className="min-h-[100svh] bg-store-ivory py-8 md:py-10" aria-busy="true">
      <div className="container-main">
        <div className="mb-5 h-4 w-40 rounded skeleton-shimmer" />
        <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
          <div className="hidden h-96 rounded-xl skeleton-shimmer lg:block" />
          <div>
            <div className="mb-4 h-9 w-56 rounded skeleton-shimmer" />
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-store-divider bg-white p-3">
                  <div className="h-36 rounded-lg skeleton-shimmer md:h-44" />
                  <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                  <div className="mt-2 h-3 w-1/2 rounded skeleton-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const PAGER_BTN =
  'flex h-11 w-11 items-center justify-center rounded-full border border-store-divider bg-white text-store-navy shadow-sm transition hover:border-store-navy/40 hover:bg-ivory-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-navy disabled:pointer-events-none disabled:opacity-35';

export default function ProductsPageClient(props: InitialCatalog) {
  return (
    <Suspense fallback={<ProductsPageFallback />}>
      <ProductsContent {...props} />
    </Suspense>
  );
}
