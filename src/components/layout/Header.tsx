'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, LayoutGrid, Menu, Search, ShoppingCart, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import { IM_ZONE_SLOGAN } from '@/lib/brandCopy';
import { PUBLIC_CATEGORY_SELECT } from '@/lib/publicCatalogSelect';
import { supabase } from '@/lib/supabase';
import { normalizeCategory } from '@/lib/storefront';
import { STOREFRONT_RETAIL_DEPARTMENTS } from '@/lib/retailNav';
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
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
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
  const pathname = usePathname();
  const router = useRouter();
  const ar = language === 'ar';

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
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 4);
      setCompactHeader(y > 80);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setAuthUser(data.session?.user ?? null);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setAuthReady(true);
      });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuthUser(session?.user ?? null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void supabase
      .from('categories')
      .select(PUBLIC_CATEGORY_SELECT)
      .eq('is_active', true)
      .order('slug', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) {
          if (error && process.env.NODE_ENV !== 'production') {
            console.warn('[Header] categories fetch:', error.message);
          }
          setCategories([]);
          return;
        }
        setCategories(data.map((r) => normalizeCategory(r as unknown as Record<string, unknown>)));
      });
    return () => {
      active = false;
    };
  }, []);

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

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/account/login');
  }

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
      className={`sticky top-0 z-50 w-full border-b border-black/25 bg-store-navy/95 text-white backdrop-blur-md transition-[box-shadow,backdrop-filter,background-color] duration-300 ${scrolled ? 'shadow-lg shadow-black/40' : 'shadow-sm shadow-black/20'}`}
    >
      {/* 2 - Main bar: wordmark + search + actions */}
      <div className="border-b border-white/10 bg-store-navy">
        <div className="container-main flex flex-wrap items-center gap-3 py-3 md:flex-nowrap md:gap-6 md:py-3.5">
          <Link href="/" className="group flex shrink-0 flex-col gap-0.5 py-1 ps-1 transition-opacity duration-200 hover:opacity-95">
            <Image
              src="/brand/imzone-logo-white.svg"
              alt="IM ZONE"
              width={196}
              height={52}
              className="h-9 w-auto max-w-[min(46vw,196px)] object-contain object-left transition-transform duration-300 group-hover:scale-[1.02] md:h-11"
              priority
              unoptimized
            />
            <span className="max-w-[min(72vw,220px)] truncate text-[8px] font-medium leading-tight tracking-wide text-white/60 sm:text-[9px]">
              {ar ? IM_ZONE_SLOGAN.ar : IM_ZONE_SLOGAN.en}
            </span>
          </Link>

          <form onSubmit={handleSearchSubmit} className={`order-last w-full min-w-0 transition-all duration-300 ${compactHeader ? 'md:max-h-0 md:overflow-hidden md:opacity-0 md:py-0' : 'md:order-none md:flex-1 md:px-2'}`}>
            <div className="relative mx-auto w-full max-w-2xl">
              <Search size={19} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-store-navy/45 ltr:left-3.5 rtl:right-3.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 200)}
                placeholder={t('searchPlaceholder')}
                className="h-12 w-full rounded-xl border-2 border-white/35 bg-white py-2 text-[15px] text-store-ink shadow-[0_6px_16px_rgba(0,0,0,0.12)] transition-[border-color,box-shadow] duration-200 ltr:pl-11 ltr:pr-3.5 rtl:pr-11 rtl:pl-3.5 placeholder:text-gray-500 focus:border-store-wood focus:outline-none focus:ring-2 focus:ring-store-wood/35 md:h-[3.25rem] md:text-base"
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
                            <p className="text-[11px] font-semibold text-store-wood">{product.price > 0 ? `${product.price} EGP` : (ar ? 'سعر حسب الصفحة' : 'Price on page')}</p>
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
            {authReady && (
              <div className="hidden md:block">
                {authUser ? (
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="inline-flex h-11 items-center rounded-xl border-2 border-white/25 px-4 text-xs font-semibold transition-colors hover:bg-white/[0.07]"
                  >
                    {ar ? 'خروج' : 'Logout'}
                  </button>
                ) : (
                  <Link
                    href="/account"
                    className="inline-flex h-11 items-center rounded-xl border-2 border-white/25 px-4 text-xs font-semibold transition-colors hover:bg-white/[0.07]"
                  >
                    <UserRound size={16} className="me-1.5 opacity-95" />
                    {ar ? 'حساب' : 'Account'}
                  </Link>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              className="inline-flex h-10 items-center rounded-lg border border-white/25 px-2.5 text-[11px] font-semibold text-store-wood transition-colors hover:bg-white/[0.07] md:h-11 md:px-3"
            >
              {language === 'en' ? 'EN/AR' : 'AR/EN'}
            </button>
            <Link
              href="/cart"
              aria-label={t('cart')}
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 transition-colors hover:bg-white/[0.07] md:h-11 md:w-11"
            >
              <ShoppingCart size={19} />
              {itemCount > 0 && (
                <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center bg-store-wood px-1 text-[9px] font-bold text-white">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/25 md:hidden"
              aria-label="Menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {/* 3 - Navigation + mega menu */}
      <nav className="hidden border-b border-black/20 bg-[#0f2840] md:block" aria-label="Primary">
        <div className="container-main flex flex-wrap items-stretch gap-0">
          {primaryNav.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative border-e border-white/10 px-4 py-3.5 text-[12px] font-semibold tracking-wide transition-colors duration-200 lg:px-5 lg:text-[13px] ${
                  active
                    ? 'bg-white/[0.08] text-white after:absolute after:bottom-0 after:start-4 after:end-4 after:h-[3px] after:rounded-full after:bg-store-wood lg:after:start-5 lg:after:end-5'
                    : 'text-white/85 decoration-store-wood/0 underline-offset-[10px] hover:bg-white/[0.06] hover:text-white hover:underline hover:decoration-store-wood hover:decoration-2'
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <div ref={megaRef} className="relative flex items-stretch">
            <button
              type="button"
              onClick={() => setMegaOpen((o) => !o)}
              className={`relative flex items-center gap-2 border-e border-white/10 px-4 py-3.5 text-[12px] font-semibold transition-colors duration-200 lg:px-5 lg:text-[13px] ${
                megaOpen
                  ? 'bg-white/[0.08] text-white after:absolute after:bottom-0 after:start-4 after:end-4 after:h-[3px] after:rounded-full after:bg-store-wood lg:after:start-5 lg:after:end-5'
                  : 'text-white/85 hover:bg-white/[0.06] hover:text-white'
              }`}
              aria-expanded={megaOpen}
            >
              <LayoutGrid size={16} strokeWidth={2} className="text-store-wood" aria-hidden />
              <span>{ar ? 'تصفح الأقسام' : 'Browse Categories'}</span>
              <ChevronDown size={14} className={megaOpen ? 'rotate-180 transition-transform duration-200' : 'transition-transform duration-200'} />
            </button>
            {megaOpen && (
              <div className="absolute start-0 top-full z-50 min-w-[min(100vw-1.5rem,820px)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-b-lg border border-store-divider bg-white text-store-ink shadow-[0_20px_38px_rgba(0,0,0,0.12)]">
                <div className="max-h-[min(68vh,520px)] min-w-0 overflow-y-auto p-4">
                  <p className="border-b border-store-divider pb-2 text-[10px] font-bold uppercase tracking-[0.22em] text-store-wood">
                    {ar ? 'الأقسام الرئيسية' : 'Main departments'}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3">
                    {STOREFRONT_RETAIL_DEPARTMENTS.map((d) => (
                      <Link
                        key={d.slug}
                        href={`/products?category=${d.slug}`}
                        onClick={() => setMegaOpen(false)}
                        className="group rounded-md border border-store-divider bg-gradient-to-b from-white to-ivory-50/90 p-2.5 transition-all hover:border-store-wood/45 hover:shadow-sm"
                      >
                        <span className="font-display text-[13px] font-semibold text-store-navy group-hover:text-store-wood">
                          {ar ? d.ar : d.en}
                        </span>
                        <span className="mt-1 line-clamp-2 block text-[10px] leading-snug text-store-muted">
                          {(ar ? d.subAr : d.subEn).slice(0, 3).join(ar ? '، ' : ', ')}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-store-divider pt-3">
                    <Link href="/contact" onClick={() => setMegaOpen(false)} className="text-xs font-semibold text-store-navy hover:text-store-wood hover:underline">
                      {ar ? 'دعم قبل الشراء' : 'Support before buying'}
                    </Link>
                    <Link href="/categories" onClick={() => setMegaOpen(false)} className="text-xs font-bold text-store-wood hover:underline">
                      {ar ? 'فهرس الأقسام الكامل' : 'Full category index'}
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="relative z-[60] max-h-[min(85vh,640px)] overflow-y-auto border-t border-white/10 bg-store-navy md:hidden animate-soft-fade">
          <div className="container-main divide-y divide-white/10 py-1">
            {primaryNav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={`block py-2.5 text-sm font-semibold ${isActive(link.href) ? 'text-store-wood' : ''}`}
              >
                {link.label}
              </Link>
            ))}
            <div className="py-2">
              <p className="px-0 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-store-wood/90">
                {ar ? 'تسوق حسب القسم' : 'Shop by department'}
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {STOREFRONT_RETAIL_DEPARTMENTS.map((d) => (
                  <Link
                    key={d.slug}
                    href={`/products?category=${d.slug}`}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-sm font-semibold text-white hover:border-store-wood/50 hover:bg-white/[0.1]"
                  >
                    {ar ? d.ar : d.en}
                  </Link>
                ))}
              </div>
            </div>
            <Link href="/categories" onClick={() => setMobileOpen(false)} className="block py-2.5 text-sm font-semibold text-white/90">
              {ar ? 'فهرس الأقسام الكامل' : 'Full category index'}
            </Link>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              className="block w-full py-2.5 text-start text-sm font-semibold"
            >
              {language === 'en' ? 'العربية' : 'English'}
            </button>
            <Link href="/account" onClick={() => setMobileOpen(false)} className="block py-2.5 text-sm font-semibold">
              {ar ? 'الحساب' : 'Account'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
