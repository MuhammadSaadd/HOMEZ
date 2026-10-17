'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Tag } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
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

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const { data } = await supabase
        .from('products')
        .select(PRODUCTS_GRID_SELECT)
        .eq('is_active', true)
        .eq('client_approved', true)
        .not('price', 'is', null)
        .not('image', 'is', null)
        .order('id')
        .limit(50);
      if (!active) return;
      setProducts((data ?? []).map((row) =>
        sanitizeProductForPublic(normalizeProduct(row as unknown as Record<string, unknown>))));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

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
        <nav className="mb-5 flex items-center gap-1.5 text-[13px] text-gray-500">
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={13} className="rtl:rotate-180" />
          <span className="font-semibold text-gray-800">{t('offers')}</span>
        </nav>

        <section className="mb-6 rounded-xl border border-store-divider bg-white p-5 shadow-sm md:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-store-wood">IM ZONE</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-store-navy md:text-3xl">
            {ar ? 'عروض المتجر الحالية' : 'Current Store Offers'}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-store-muted md:text-[15px]">
            {ar
              ? 'نعرض منتجات بسعر أفضل أو باقات أو قيمة يومية حقيقية عند التوفر. بدون عدّ تنازلي وهمي — فقط اختيارات فعلية من الكتالوج الحالي.'
              : 'We highlight products with better pricing, bundles, or strong everyday value when available. No fake countdowns - just real selections from the current catalog.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="/products?category=offers" className="btn-outline text-xs md:text-sm">
              {ar ? 'فتحها داخل صفحة المنتجات' : 'Open in products filters'}
            </Link>
            <Link href="/products" className="btn-primary text-xs md:text-sm">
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
        ) : offers.length === 0 ? (
          <div className="rounded-xl border border-store-divider bg-white p-10 text-center shadow-sm">
            <Tag size={28} className="mx-auto text-store-muted" />
            <p className="mt-3 font-semibold text-store-navy">
              {ar ? 'لا توجد عروض فعالة حالياً.' : 'No active offers right now.'}
            </p>
            <p className="mt-1 text-sm text-store-muted">
              {ar ? 'يمكنك تصفح الكتالوج الكامل.' : 'You can continue browsing the full catalog.'}
            </p>
            <Link href="/products" className="btn-outline mt-4 inline-flex">
              {ar ? 'تصفح المنتجات' : 'Browse products'}
            </Link>
          </div>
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
