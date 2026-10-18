'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import ServiceState from '@/components/ui/ServiceState';
import { useLanguage } from '@/context/LanguageContext';
import { PRODUCTS_GRID_SELECT } from '@/lib/homepageMerchandising';
import { supabase } from '@/lib/supabase';
import { normalizeProduct } from '@/lib/storefront';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { Product } from '@/types';

export default function OffersPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setFailed(false);
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCTS_GRID_SELECT)
        .eq('is_active', true)
        .eq('client_approved', true)
        .not('price', 'is', null)
        .not('image', 'is', null)
        .order('id')
        .limit(50);
      if (!active) return;
      if (error) {
        setProducts([]);
        setFailed(true);
        setLoading(false);
        return;
      }
      setProducts((data ?? []).map((row) =>
        sanitizeProductForPublic(normalizeProduct(row as unknown as Record<string, unknown>))));
      setLoading(false);
    }
    void load().catch(() => {
      if (!active) return;
      setFailed(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  const offers = useMemo(
    () => products.filter((product) => (product.marketPrice ?? 0) > product.price),
    [products],
  );
  const featuredOffers = useMemo(() => offers.filter((product) => product.featuredHomepage || product.isFeatured).slice(0, 8), [offers]);
  const bundleReady = useMemo(() => offers.filter((product) => {
    const source = `${product.category} ${product.name}`.toLowerCase();
    return ['coffee', 'capsule', 'bean', 'filter', 'grinder', 'kettle', 'machine'].some((keyword) => source.includes(keyword));
  }).slice(0, 8), [offers]);
  const clearanceCandidates = useMemo(() => offers.filter((product) => product.stockCount > 0 && product.stockCount <= 3).slice(0, 8), [offers]);

  return (
    <div className="bg-store-ivory py-8 md:py-10">
      <div className="container-main">
        <nav className="mb-5 flex items-center gap-1.5 text-[13px] text-gray-500" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={13} className="rtl:rotate-180" aria-hidden />
          <span className="font-semibold text-gray-800" aria-current="page">{t('offers')}</span>
        </nav>

        <section className="mb-6 rounded-xl border border-store-divider bg-white p-5 md:p-6">
          <h1 className="font-display text-2xl font-bold text-store-navy md:text-3xl">
            {ar ? 'العروض الحالية' : 'Current offers'}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-store-muted md:text-[15px]">
            {ar
              ? 'منتجات سعرها الحالي أقل من السعر المرجعي المسجّل لها في الكتالوج.'
              : 'Products whose current price is below the reference price recorded for them in the catalogue.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="/products?category=offers" className="btn-outline">
              {ar ? 'عرضها مع الفلاتر' : 'View with filters'}
            </Link>
            <Link href="/products" className="btn-primary">
              {ar ? 'كل المنتجات' : 'All products'}
            </Link>
          </div>
        </section>

        {loading ? (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-gray-200 bg-white p-3">
                <div className="h-36 rounded-xl skeleton-shimmer md:h-44" />
                <div className="mt-3 h-3 w-2/3 rounded skeleton-shimmer" />
                <div className="mt-2 h-3 w-1/2 rounded skeleton-shimmer" />
                <div className="mt-4 h-9 rounded-xl skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : failed ? (
          <ServiceState kind="unavailable" onRetry={() => setAttempt((n) => n + 1)} />
        ) : offers.length === 0 ? (
          <ServiceState
            kind="empty"
            title={ar ? 'لا توجد عروض فعالة حاليًا' : 'No active offers right now'}
            body={ar ? 'يمكنك تصفح الكتالوج الكامل.' : 'You can keep browsing the full catalogue.'}
            action={{ href: '/products', label: ar ? 'تصفح المنتجات' : 'Browse products' }}
          />
        ) : (
          <div className="space-y-7">
            {featuredOffers.length > 0 && (
              <section>
                <h2 className="mb-3 font-display text-xl font-semibold text-store-navy">{ar ? 'عروض مميزة' : 'Featured Offers'}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                  {featuredOffers.map((product) => <ProductCard key={product.id} product={product} compact />)}
                </div>
              </section>
            )}
            {bundleReady.length > 0 && (
              <section>
                <h2 className="mb-3 font-display text-xl font-semibold text-store-navy">{ar ? 'ترشيحات لتجهيز متكامل' : 'Bundle-ready picks'}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                  {bundleReady.map((product) => <ProductCard key={product.id} product={product} compact />)}
                </div>
              </section>
            )}
            {clearanceCandidates.length > 0 && (
              <section>
                <h2 className="mb-3 font-display text-xl font-semibold text-store-navy">{ar ? 'عروض بكميات محدودة' : 'Limited-stock offers'}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                  {clearanceCandidates.map((product) => <ProductCard key={product.id} product={product} compact />)}
                </div>
              </section>
            )}
            {featuredOffers.length === 0 && bundleReady.length === 0 && clearanceCandidates.length === 0 && (
              <section>
                <h2 className="mb-3 font-display text-xl font-semibold text-store-navy">{ar ? 'كل العروض المتاحة' : 'All available offers'}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                  {offers.map((product) => <ProductCard key={product.id} product={product} compact />)}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
