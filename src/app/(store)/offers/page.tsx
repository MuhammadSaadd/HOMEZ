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
import { hasApprovedPrice, marketComparisonOf, validCompareAt, type MarketReference } from '@/lib/pricing';

export default function OffersPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const [products, setProducts] = useState<Product[]>([]);
  const [refs, setRefs] = useState<Record<string, MarketReference>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setFailed(false);
      // Owner-approved, enabled market comparisons (price + date only); disabled ones are never returned.
      const refsPromise: Promise<Record<string, MarketReference>> = fetch('/api/storefront/market-comparisons')
        .then((r) => (r.ok ? r.json() : { items: {} }))
        .then((j) => (j && typeof j.items === 'object' ? j.items : {}))
        .catch(() => ({}));
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCTS_GRID_SELECT)
        .eq('is_active', true)
        .eq('client_approved', true)
        .is('deleted_at', null)
        .not('price', 'is', null)
        .order('id')
        .limit(1000);
      const refMap = await refsPromise;
      if (!active) return;
      if (error) {
        setProducts([]);
        setFailed(true);
        setLoading(false);
        return;
      }
      setRefs(refMap);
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

  // Genuine homeX discounts (compare-at above the approved selling price) and active market comparisons
  // (owner-enabled, at least 5% saving, enforced in marketComparisonOf). The card labels each one correctly.
  const { offers, discountCount, marketCount } = useMemo(() => {
    const rows: { product: Product; saving: number; kind: 'discount' | 'market' }[] = [];
    for (const product of products) {
      if (!hasApprovedPrice(product)) continue;
      const old = validCompareAt(product.price, product.oldPrice);
      if (old !== null) { rows.push({ product, saving: ((old - product.price) / old) * 100, kind: 'discount' }); continue; }
      const m = marketComparisonOf(product.price, refs[String(product.id)]);
      if (m) rows.push({ product, saving: m.percent, kind: 'market' });
    }
    rows.sort((a, b) => Number(b.product.stockCount > 0) - Number(a.product.stockCount > 0) || b.saving - a.saving);
    return {
      offers: rows.map((r) => r.product),
      discountCount: rows.filter((r) => r.kind === 'discount').length,
      marketCount: rows.filter((r) => r.kind === 'market').length,
    };
  }, [products, refs]);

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
            {ar ? 'العروض والتوفير' : 'Offers & market savings'}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-store-muted md:text-[15px]">
            {ar
              ? 'منتجات سعرها في homeX أقل من سعر مرجعي لنفس الموديل في السوق (مش سعر سابق لـ homeX)، بالإضافة لخصومات homeX الحقيقية. السعر المعروض هو ما تدفعه عند الاستلام.'
              : 'Products where the homeX price is below a verified market reference for the same model (not a previous homeX price), plus genuine homeX discounts. The price shown is what you pay on delivery.'}
          </p>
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
            body={ar ? 'لا توجد خصومات حاليًا. تابعنا قريبًا أو تصفح الكتالوج الكامل.' : 'There are no discounts at the moment. Check back soon or browse the full catalogue.'}
            action={{ href: '/products', label: ar ? 'تصفح المنتجات' : 'Browse products' }}
          />
        ) : (
          <section aria-label={ar ? 'العروض' : 'Offers'}>
            <p className="mb-3 text-sm font-semibold text-store-muted">
              {ar
                ? `${offers.length} منتج · ${marketCount} توفير مقارنة بالسوق · ${discountCount} خصم من homeX`
                : `${offers.length} product${offers.length === 1 ? '' : 's'} · ${marketCount} market saving${marketCount === 1 ? '' : 's'} · ${discountCount} homeX discount${discountCount === 1 ? '' : 's'}`}
            </p>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {offers.map((product) => <ProductCard key={product.id} product={product} compact />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
