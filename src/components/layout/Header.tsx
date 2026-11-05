'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, LayoutGrid, Menu, Search, ShoppingCart, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/context/CartContext';
import { ORDERING_ENABLED } from '@/lib/sitePublic';
import { useLanguage } from '@/context/LanguageContext';
import { BRAND_TAGLINE } from '@/lib/brand';
import HomexLogo from '@/components/brand/HomexLogo';
import { normalizeCategory } from '@/lib/storefrontNormalize';
import { formatPrice } from '@/lib/format';
import { getActiveCategoryRows } from '@/lib/catalogIndexClient';
import { STOREFRONT_RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { RETAIL_CHILD_CHIPS } from '@/lib/catalog/retailBrowsing';
import { departmentChildren, useDepartmentAvailability, visibleDepartments } from '@/lib/departmentAvailability';
import { Category, Product } from '@/types';
import {
  collapseSearchWhitespace,
  getSearchQueryCorrection,
  normalizeSearchText,
} from '@/lib/catalog/smartSearch';

export default function Header() {
  const { itemCount } = useCart();
  const { language, setLanguage, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [compactHeader, setCompactHeader] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchSuggest, setSearchSuggest] = useState<{
    products: Product[];
    brands: string[];
    category_slugs: string[];
  } | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const megaRef = useRef<HTMLDivElement>(null);
  const megaButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const ar = language === 'ar';
  const { availability } = useDepartmentAvailability();
  const navDepartments = visibleDepartments(STOREFRONT_RETAIL_DEPARTMENTS, availability);

  function isActive(href: string) {
    if (href === '/') return pathname === '/' || pathname === '';
    return pathname.startsWith(href.split('?')[0].split('#')[0]);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = collapseSearchWhitespace(searchQuery);
    if (!normalizeSearchText(searchQuery).length) {
      router.push('/products');
      setMobileOpen(false);
      return;
    }
    router.push(`/products?q=${encodeURIComponent(q)}`);
    setMobileOpen(false);
  }

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) setMegaOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (megaRef.current?.contains(document.activeElement)) megaButtonRef.current?.focus();
        setMegaOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  /* Close menus after client-side navigation. */
  useEffect(() => {
    setMobileOpen(false);
    setMegaOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 4);
      setCompactHeader(y > 80);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /* Categories only map suggestion slugs to names, so load them on first search use, not on every page view. */
  const [categoriesWanted, setCategoriesWanted] = useState(false);
  useEffect(() => {
    if (!categoriesWanted) return;
    let active = true;
    void getActiveCategoryRows().then(({ data, error }) => {
      if (!active) return;
      if (error || !data) {
        if (error && process.env.NODE_ENV !== 'production') {
          console.warn('[Header] categories fetch:', error.message);
        }
        setCategories([]);
        return;
      }
      setCategories(data.map((r) => normalizeCategory(r)));
    });
    return () => {
      active = false;
    };
  }, [categoriesWanted]);

  useEffect(() => {
    let active = true;
    const norm = normalizeSearchText(debouncedSearch);
    if (norm.length < 2) {
      setSearchSuggest(null);
      return () => {
        active = false;
      };
    }
    const q = collapseSearchWhitespace(debouncedSearch);
    const ac = new AbortController();
    const run = async () => {
      try {
        const res = await fetch(`/api/store/search-suggest?q=${encodeURIComponent(q)}`, {
          signal: ac.signal,
          cache: 'no-store',
        });
        const raw = await res.json().catch(() => ({})) as {
          ok?: boolean;
          products?: Product[];
          brands?: string[];
          category_slugs?: string[];
        };
        if (!active || ac.signal.aborted) return;
        if (!raw?.ok || !Array.isArray(raw.products)) {
          setSearchSuggest(null);
          return;
        }
        setSearchSuggest({
          products: raw.products,
          brands: Array.isArray(raw.brands) ? raw.brands : [],
          category_slugs: Array.isArray(raw.category_slugs) ? raw.category_slugs : [],
        });
      } catch {
        if (active && !ac.signal.aborted) setSearchSuggest(null);
      }
    };
    void run();
    return () => {
      active = false;
      ac.abort();
    };
  }, [debouncedSearch]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(collapseSearchWhitespace(searchQuery)), 210);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const normalizedDebounced = normalizeSearchText(debouncedSearch);

  const suggestionProducts = (searchSuggest?.products ?? []).slice(0, 5);

  const suggestionBrands = (searchSuggest?.brands ?? []).slice(0, 8);

  const suggestionCategories = (() => {
    if (!searchSuggest?.category_slugs?.length) return [] as Category[];
    return searchSuggest.category_slugs
      .map((slug) => categories.find((c) => c.slug.toLowerCase() === slug.toLowerCase()))
      .filter((c): c is Category => Boolean(c))
      .slice(0, 5);
  })();

  const searchIntentHint =
    normalizedDebounced.length > 0 && debouncedSearch.trim()
      ? getSearchQueryCorrection(debouncedSearch.trim())
      : null;

  /** Avoid showing correction-only panel with no clickable rows — intent line is inlined when results exist too. */
  const hasAutocompleteRows =
    suggestionProducts.length > 0 || suggestionBrands.length > 0 || suggestionCategories.length > 0;

  const showSuggestions =
    searchOpen && normalizedDebounced.length >= 2 && hasAutocompleteRows;

  const primaryNav = [
    { label: t('home'), href: '/' },
    { label: ar ? 'المتجر' : 'Shop', href: '/products' },
    { label: t('offers'), href: '/offers' },
    { label: ar ? 'من نحن' : 'About', href: '/about' },
    { label: t('contact'), href: '/contact' },
  ];

  return (
    <header
      className={`sticky top-0 z-50 w-full bg-store-navy text-white transition-shadow duration-300 ${scrolled ? 'shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)]' : ''}`}
    >
      {/* 2 - Main bar: wordmark + search + actions */}
      <div className="border-b border-white/10 bg-store-navy">
        <div className="container-main flex flex-wrap items-center gap-3 py-3 md:flex-nowrap md:gap-6 md:py-3.5">
          <Link href="/" aria-label={ar ? 'homeX — الصفحة الرئيسية' : 'homeX home'} className="flex shrink-0 flex-col gap-1 rounded-md py-1">
            <HomexLogo tone="light" className="text-[1.75rem] md:text-[2rem]" />
            <span className="hidden text-[11px] font-medium leading-none tracking-[0.08em] text-white/65 sm:block">
              {ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}
            </span>
          </Link>

          <form onSubmit={handleSearchSubmit} className={`order-last w-full min-w-0 transition-all duration-300 ${compactHeader ? 'md:max-h-0 md:overflow-hidden md:opacity-0 md:py-0' : 'md:order-none md:flex-1 md:px-2'}`}>
            <div className="relative mx-auto w-full max-w-2xl">
              <Search size={19} aria-hidden className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-store-muted ltr:left-3.5 rtl:right-3.5" />
              <input
                type="search"
                enterKeyHint="search"
                aria-label={ar ? 'ابحث في المتجر' : 'Search the store'}
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  setSearchOpen(true);
                  setCategoriesWanted(true);
                }}
                onBlur={() => setTimeout(() => setSearchOpen(false), 200)}
                placeholder={t('searchPlaceholder')}
                className="h-11 w-full rounded-lg border border-transparent bg-white py-2 text-base text-store-ink transition-[border-color,box-shadow] duration-200 ltr:pl-11 ltr:pr-3.5 rtl:pr-11 rtl:pl-3.5 placeholder:text-gray-500 focus:border-homex-terracotta focus:outline-none focus:ring-2 focus:ring-homex-terracotta/40 md:h-12"
              />
              {showSuggestions && (
                <div className="absolute inset-x-0 top-[calc(100%+0.35rem)] z-[60] rounded-xl border border-store-divider bg-white p-2 text-store-ink shadow-[0_18px_44px_rgba(0,0,0,0.18)] animate-soft-fade">
                  {searchIntentHint && hasAutocompleteRows ? (
                    <p className="mb-2 px-2 text-[11px] font-semibold leading-snug text-store-wood">{ar ? searchIntentHint.labelAr : searchIntentHint.labelEn}</p>
                  ) : null}
                  {suggestionProducts.length > 0 && (
                    <div className="mb-2">
                      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-store-muted">{ar ? 'منتجات' : 'Products'}</p>
                      {suggestionProducts.map((product) => (
                        <Link key={product.id} href={`/products/${product.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-ivory-50">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-store-divider bg-ivory-50">
                            {(product.imageUrl ?? (product as unknown as { image?: string }).image) ? (
                              <Image src={product.imageUrl ?? (product as unknown as { image?: string }).image ?? ''} alt="" fill className="object-contain p-1" sizes="36px" unoptimized loading="lazy" />
                            ) : (
                              <div className="h-full w-full skeleton-shimmer" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-store-navy">{product.name}</p>
                            <p className="text-[11px] font-semibold text-store-wood">{product.price > 0 ? formatPrice(product.price, language) : (ar ? 'السعر في صفحة المنتج' : 'See product page for price')}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                  {suggestionBrands.length > 0 && (
                    <div className="mb-2">
                      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-store-muted">{ar ? 'ماركات' : 'Brands'}</p>
                      <div className="flex flex-wrap gap-1.5 px-2 py-1">
                        {suggestionBrands.map((brand) => (
                          <Link key={brand} href={`/products?q=${encodeURIComponent(brand)}`} className="rounded-full border border-store-divider bg-ivory-50 px-2.5 py-1 text-xs font-semibold hover:border-store-wood/50 hover:bg-white">
                            {brand}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {suggestionCategories.length > 0 && (
                    <div>
                      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-store-muted">{ar ? 'أقسام' : 'Categories'}</p>
                      {suggestionCategories.map((category) => (
                        <Link key={category.id} href={`/products?category=${category.slug}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-ivory-50">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-store-divider bg-white text-[10px] font-bold text-store-wood">#</span>
                          <span>{ar ? category.nameAr : category.name}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>

          <div className="ms-auto flex items-center gap-1.5 md:gap-2">
            {/* Always a link to /account: that page shows sign-in or sign-out. Keeping the header free of the
                auth client removes a whole library from every page and a post-hydration layout shift. */}
            <Link
              href="/account"
              className="hidden h-11 items-center rounded-xl border-2 border-white/25 px-4 text-xs font-semibold transition-colors hover:bg-white/[0.07] md:inline-flex"
            >
              <UserRound size={16} className="me-1.5 opacity-95" aria-hidden />
              {ar ? 'حسابي' : 'Account'}
            </Link>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              lang={language === 'en' ? 'ar' : 'en'}
              aria-label={language === 'en' ? 'التبديل إلى العربية' : 'Switch to English'}
              className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-lg border border-white/25 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/[0.07]"
            >
              {language === 'en' ? 'عربي' : 'EN'}
            </button>
            {ORDERING_ENABLED && (<Link
              href="/cart"
              aria-label={itemCount > 0 ? `${t('cart')} (${itemCount})` : t('cart')}
              className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-white/25 transition-colors hover:bg-white/[0.07]"
            >
              <ShoppingCart size={19} aria-hidden />
              {itemCount > 0 && (
                <span aria-hidden className="absolute -end-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-homex-terracotta px-1 text-[11px] font-bold text-homex-charcoal">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>)}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/25 md:hidden"
              aria-label={ar ? 'القائمة' : 'Menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              {mobileOpen ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
            </button>
          </div>
        </div>
      </div>

      {/* 3 - Navigation + mega menu */}
      <nav className="hidden bg-store-petrol md:block" aria-label={ar ? 'التنقل الرئيسي' : 'Primary'}>
        <div className="container-main flex flex-wrap items-stretch gap-0">
          {primaryNav.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`relative border-e border-white/10 px-4 py-3.5 text-[12px] font-semibold tracking-wide transition-colors duration-200 lg:px-5 lg:text-[13px] ${
                  active
                    ? 'bg-white/[0.08] text-white after:absolute after:bottom-0 after:start-4 after:end-4 after:h-[3px] after:rounded-full after:bg-homex-terracotta lg:after:start-5 lg:after:end-5'
                    : 'text-white/85 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <div ref={megaRef} className="relative flex items-stretch">
            <button
              ref={megaButtonRef}
              type="button"
              onClick={() => setMegaOpen((o) => !o)}
              className={`relative flex items-center gap-2 border-e border-white/10 px-4 py-3.5 text-[12px] font-semibold transition-colors duration-200 lg:px-5 lg:text-[13px] ${
                megaOpen
                  ? 'bg-white/[0.08] text-white after:absolute after:bottom-0 after:start-4 after:end-4 after:h-[3px] after:rounded-full after:bg-homex-terracotta lg:after:start-5 lg:after:end-5'
                  : 'text-white/85 hover:bg-white/[0.06] hover:text-white'
              }`}
              aria-expanded={megaOpen}
              aria-controls="mega-menu"
            >
              <LayoutGrid size={16} strokeWidth={2} className="text-homex-terracotta-soft" aria-hidden />
              <span>{ar ? 'تصفح الأقسام' : 'Browse categories'}</span>
              <ChevronDown size={14} aria-hidden className={megaOpen ? 'rotate-180 transition-transform duration-200' : 'transition-transform duration-200'} />
            </button>
            {megaOpen && (
              <div
                id="mega-menu"
                ref={(el) => {
                  if (el && !el.contains(document.activeElement)) el.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
                }}
                className="absolute end-0 top-full z-50 w-[min(600px,calc(100vw-2rem))] rounded-b-lg border border-t-0 border-store-divider bg-white text-store-ink shadow-[0_18px_32px_rgba(24,43,45,0.14)]"
              >
                {availability.status === 'loading' ? (
                  <div className="grid gap-2 p-4" aria-busy="true">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-9 rounded skeleton-shimmer" />
                    ))}
                  </div>
                ) : navDepartments.length === 0 ? (
                  <p className="p-4 text-sm text-store-muted">
                    {ar ? 'لا توجد أقسام بها منتجات حاليًا.' : 'No departments have products yet.'}{' '}
                    <Link href="/products" onClick={() => setMegaOpen(false)} className="font-semibold text-store-navy underline">
                      {ar ? 'كل المنتجات' : 'All products'}
                    </Link>
                  </p>
                ) : (
                  <ul className="max-h-[min(70vh,480px)] divide-y divide-store-divider overflow-y-auto px-4 py-1">
                    {[...navDepartments]
                      .sort((x, y) => (availability.status === 'ready' ? (availability.bySlug[y.slug]?.count ?? 0) - (availability.bySlug[x.slug]?.count ?? 0) : 0))
                      .map((d) => {
                      const kids = departmentChildren(availability, d.slug);
                      const count = availability.status === 'ready' ? availability.bySlug[d.slug]?.count ?? 0 : 0;
                      const chips = RETAIL_CHILD_CHIPS[d.slug] ?? [];
                      return (
                        <li key={d.slug} className="py-3">
                          <Link
                            href={`/products?category=${d.slug}`}
                            onClick={() => setMegaOpen(false)}
                            className="flex items-baseline justify-between gap-3 rounded font-display text-[14px] font-semibold text-store-navy hover:text-homex-terracotta-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-navy"
                          >
                            <span>{ar ? d.ar : d.en}</span>
                            <span className="text-xs font-medium text-store-muted">{count}</span>
                          </Link>
                          {kids.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                              {kids.map((k) => {
                                const chip = chips.find((c) => c.labelEn === k.en);
                                return (
                                  <Link
                                    key={k.en}
                                    href={chip ? `/products?category=${d.slug}&child=${chip.slug}` : `/products?category=${d.slug}`}
                                    onClick={() => setMegaOpen(false)}
                                    className="rounded text-[13px] text-store-muted hover:text-store-navy hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-store-navy"
                                  >
                                    {ar ? k.ar : k.en}
                                  </Link>
                                );
                              })}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex items-center justify-between gap-2 border-t border-store-divider px-4 py-2.5">
                  <Link href="/products" onClick={() => setMegaOpen(false)} className="text-xs font-bold text-store-navy hover:underline">
                    {ar ? 'كل المنتجات' : 'All products'}
                  </Link>
                  <Link href="/categories" onClick={() => setMegaOpen(false)} className="text-xs font-semibold text-homex-terracotta-ink hover:underline">
                    {ar ? 'كل الأقسام' : 'All categories'}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div id="mobile-menu" className="relative z-[60] max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain border-t border-white/10 bg-store-navy md:hidden animate-soft-fade">
          <div className="container-main divide-y divide-white/10 py-1">
            {primaryNav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                aria-current={isActive(link.href) ? 'page' : undefined}
                className={`block py-3 text-[15px] font-semibold ${isActive(link.href) ? 'text-homex-terracotta-soft' : ''}`}
              >
                {link.label}
              </Link>
            ))}
            <div className="py-2">
              <p className="px-0 pb-2 text-xs font-semibold text-white/65">
                {ar ? 'تسوق حسب القسم' : 'Shop by department'}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {availability.status === 'loading' ? (
                  <div className="h-11 rounded-lg bg-white/10" aria-busy="true" />
                ) : navDepartments.length === 0 ? (
                  <Link href="/products" onClick={() => setMobileOpen(false)} className="rounded-lg border border-white/15 px-3 py-3 text-sm font-semibold text-white">
                    {ar ? 'كل المنتجات' : 'All products'}
                  </Link>
                ) : null}
                {navDepartments.map((d) => (
                  <Link
                    key={d.slug}
                    href={`/products?category=${d.slug}`}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-3 text-sm font-semibold text-white hover:border-homex-terracotta/60 hover:bg-white/[0.1]"
                  >
                    {ar ? d.ar : d.en}
                  </Link>
                ))}
              </div>
            </div>
            <Link href="/categories" onClick={() => setMobileOpen(false)} className="block py-3 text-[15px] font-semibold text-white/90">
              {ar ? 'فهرس الأقسام الكامل' : 'Full category index'}
            </Link>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              lang={language === 'en' ? 'ar' : 'en'}
              className="block w-full py-3 text-start text-[15px] font-semibold"
            >
              {language === 'en' ? 'العربية' : 'English'}
            </button>
            <Link href="/account" onClick={() => setMobileOpen(false)} className="block py-3 text-[15px] font-semibold">
              {ar ? 'الحساب' : 'Account'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
