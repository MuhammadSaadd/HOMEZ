'use client';

/* eslint-disable @next/next/no-img-element */

import { ORDERING_ENABLED } from '@/lib/sitePublic';
import Link from 'next/link';
import { ArrowRight, ChevronRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import TrustBadges from '@/components/ui/TrustBadges';
import CartSkeleton from '@/components/ui/CartSkeleton';
import ProductImage from '@/components/ui/ProductImage';
import RetailIcon from '@/components/ui/RetailIcon';
import { Product } from '@/types';
import { formatPrice } from '@/lib/format';
import { MIN_DELIVERY_FEE } from '@/lib/deliveryZones';
import { trackInitiateCheckout } from '@/lib/analytics';
import { stockStateOf, stockLabel } from '@/lib/pricing';


function CartPageInner() {
  const { items, total, itemCount, removeItem, updateQuantity, clearCart, hydrated } = useCart();
  const blocked = items.some((i) => !i.variantId && !(Number(i.product.stockCount) > 0));
  const { language, t } = useLanguage();

  // Delivery depends on the governorate chosen at checkout; the cart shows the lowest fee as "from".
  const shippingFee = MIN_DELIVERY_FEE;
  const grandTotal = total + shippingFee;

  if (!hydrated) return <CartSkeleton />;

  if (items.length === 0) {
    return (
      <div className="container-main py-20 text-center">
        <ShoppingBag size={56} className="mx-auto mb-4 text-gray-300" />
        <h2 className="mb-2 text-xl font-bold text-gray-800">{language === 'ar' ? 'السلة فارغة' : 'Your cart is empty'}</h2>
        <p className="mb-6 text-gray-500">{language === 'ar' ? 'أضف منتجات إلى السلة للمتابعة.' : 'Add products to your cart to continue.'}</p>
        <Link href="/products" className="btn-primary">{t('shopNow')}</Link>
      </div>
    );
  }

  return (
    <div className="bg-ivory-50 py-8">
      <div className="container-main">
        <nav className="mb-6 flex items-center gap-1.5 text-sm text-gray-500">
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" aria-hidden />
          <span className="font-semibold text-gray-950" aria-current="page">{t('cart')} ({itemCount})</span>
        </nav>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 p-4">
              <h1 className="text-lg font-extrabold text-gray-950">{t('cart')} ({itemCount})</h1>
              <button type="button" onClick={clearCart} className="flex min-h-[44px] items-center gap-1 px-2 text-sm font-bold text-gray-600 hover:text-wood-800">
                <Trash2 size={15} aria-hidden /> {language === 'ar' ? 'مسح الكل' : 'Clear all'}
              </button>
            </div>
            <div className="divide-y divide-gray-100">
              {items.map(({ product, quantity, cartKey, variantLabel }) => {
                const name = language === 'ar' && product.nameAr ? product.nameAr : product.name;
                const category = language === 'ar' && product.categoryAr ? product.categoryAr : product.category;
                const lineKey = cartKey ?? product.id;

                return (
                  <div key={lineKey} className="flex gap-4 p-4">
                    <Link href={`/products/${product.id}`} tabIndex={-1} aria-hidden>
                      <CartThumb product={product} alt={name} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/products/${product.id}`} className="line-clamp-2 min-w-0 text-sm font-bold text-gray-950 hover:text-brand-700">{name}</Link>
                        <button type="button" onClick={() => removeItem(product.id, lineKey)} className="-mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-700" aria-label={language === 'ar' ? `إزالة ${name}` : `Remove ${name}`}><Trash2 size={16} aria-hidden /></button>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">{category}</p>
                      {variantLabel && <p className="mt-1 text-xs font-semibold text-gray-700">{variantLabel}</p>}
                      {!variantLabel && stockStateOf(product.stockCount) !== 'in_stock' && (
                        <p className={`mt-1 text-xs font-semibold ${product.stockCount > 0 ? 'text-homex-terracotta-ink' : 'text-red-700'}`}>
                          {stockLabel(stockStateOf(product.stockCount), language === 'ar')}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center overflow-hidden rounded-md border border-gray-300">
                          <button type="button" onClick={() => updateQuantity(product.id, quantity - 1, lineKey)} className="flex h-11 w-11 items-center justify-center hover:bg-gray-50" aria-label={language === 'ar' ? `تقليل كمية ${name}` : `Decrease quantity of ${name}`}><Minus size={14} aria-hidden /></button>
                          <span className="w-9 text-center text-sm font-bold" aria-live="polite">{quantity}</span>
                          <button type="button" onClick={() => updateQuantity(product.id, Math.min(product.stockCount, quantity + 1), lineKey)} className="flex h-11 w-11 items-center justify-center hover:bg-gray-50 disabled:opacity-40" disabled={quantity >= product.stockCount} aria-label={language === 'ar' ? `زيادة كمية ${name}` : `Increase quantity of ${name}`}><Plus size={14} aria-hidden /></button>
                        </div>
                        <div className="text-end">
                          <p className="font-bold text-gray-950">{formatPrice(product.price * quantity, language)}</p>
                          {quantity > 1 && (
                            <p className="text-xs text-gray-600">{formatPrice(product.price, language)} {language === 'ar' ? 'للقطعة' : 'each'}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="space-y-4">
            <div className="card p-5">
              <h2 className="mb-4 text-lg font-extrabold text-gray-950">{t('orderSummary')}</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-gray-600"><span>{language === 'ar' ? 'المجموع الفرعي' : 'Subtotal'} ({itemCount})</span><span className="font-bold text-gray-950">{formatPrice(total, language)}</span></div>
                <div className="flex justify-between text-gray-600"><span>{language === 'ar' ? 'الشحن' : 'Shipping'}</span><span className="font-bold text-gray-950">{language === 'ar' ? 'من' : 'From'} {formatPrice(shippingFee, language)}</span></div>
              </div>
              <div className="mt-4 flex justify-between border-t border-gray-200 pt-4 text-lg font-extrabold text-gray-950">
                <span>{language === 'ar' ? 'الإجمالي' : 'Total'}</span>
                <span>{language === 'ar' ? 'من' : 'From'} {formatPrice(grandTotal, language)}</span>
              </div>
              {blocked ? (
                <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
                  {language === 'ar' ? 'بعض المنتجات نفدت كميتها. احذفها للمتابعة.' : 'Some items are sold out. Remove them to continue.'}
                </p>
              ) : (
              <Link
                href="/checkout"
                onClick={() =>
                  trackInitiateCheckout({
                    currency: 'EGP',
                    value: grandTotal,
                    items: items.map(({ product, quantity }) => ({
                      id: product.id,
                      sku: product.sku,
                      name: product.name,
                      category: product.category,
                      price: product.price,
                      quantity,
                    })),
                  })
                }
                className="btn-primary mt-5 min-h-12 w-full"
              >
                {t('checkout')} <ArrowRight size={16} className="rtl:rotate-180" />
              </Link>
              )}
              <p className="mt-3 text-center text-xs font-semibold text-gray-500">
                {language === 'ar'
                  ? 'الدفع عند الاستلام، مع دعم قبل الشراء وبعده.'
                  : 'Cash on delivery, with help before and after you buy.'}
              </p>
            </div>
            <Link href="/products" className="btn-outline w-full">{t('continueShopping')}</Link>
          </aside>
        </div>

        <div className="mt-10">
          <TrustBadges />
        </div>
      </div>
    </div>
  );
}

function CartThumb({ product, alt }: { product: Product; alt: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
      {product.imageUrl && !failed ? (
        <div className="absolute inset-2">
          <ProductImage src={product.imageUrl} alt={alt} sizes="80px" className="object-contain" />
        </div>
      ) : (
        <RetailIcon name={product.icon} size={32} className="text-gray-600" />
      )}
    </div>
  );
}

export default function CartPage() {
  const { language } = useLanguage();
  if (ORDERING_ENABLED) return <CartPageInner />;
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <p className="text-lg font-bold text-gray-900">
        {language === 'ar' ? 'الطلب أونلاين غير متاح حاليًا.' : 'Online ordering is not available yet.'}
      </p>
      <Link href="/products" className="mt-4 inline-block font-semibold underline">
        {language === 'ar' ? 'تصفح المنتجات' : 'Browse products'}
      </Link>
    </div>
  );
}
