'use client';

/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { ArrowRight, ChevronRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import TrustBadges from '@/components/ui/TrustBadges';
import RetailIcon from '@/components/ui/RetailIcon';
import { Product } from '@/types';
import { formatPrice } from '@/lib/format';
import { trackInitiateCheckout } from '@/lib/analytics';

const SHIPPING_THRESHOLD = 500;

export default function CartPage() {
  const { items, total, itemCount, removeItem, updateQuantity, clearCart } = useCart();
  const { language, t } = useLanguage();

  const shippingFee = total >= SHIPPING_THRESHOLD ? 0 : 50;
  const grandTotal = total + shippingFee;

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
          <ChevronRight size={14} className="rtl:rotate-180" />
          <span className="font-semibold text-gray-950">{t('cart')} ({itemCount})</span>
        </nav>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 p-4">
              <h1 className="text-lg font-extrabold text-gray-950">{t('cart')} ({itemCount})</h1>
              <button onClick={clearCart} className="flex items-center gap-1 text-sm font-bold text-gray-600 hover:text-wood-800">
                <Trash2 size={15} /> {language === 'ar' ? 'مسح الكل' : 'Clear all'}
              </button>
            </div>
            <div className="divide-y divide-gray-100">
              {items.map(({ product, quantity, cartKey, variantLabel }) => {
                const name = language === 'ar' && product.nameAr ? product.nameAr : product.name;
                const category = language === 'ar' && product.categoryAr ? product.categoryAr : product.category;
                const lineKey = cartKey ?? product.id;

                return (
                  <div key={lineKey} className="flex gap-4 p-4">
                    <Link href={`/products/${product.id}`}>
                      <CartThumb product={product} alt={name} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/products/${product.id}`} className="line-clamp-2 text-sm font-bold text-gray-950 hover:text-brand-700">{name}</Link>
                      <p className="mt-1 text-xs text-gray-500">{category}</p>
                      {variantLabel && <p className="mt-1 text-xs font-semibold text-gray-700">{variantLabel}</p>}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center overflow-hidden rounded-md border border-gray-300">
                          <button onClick={() => updateQuantity(product.id, quantity - 1, lineKey)} className="flex h-8 w-8 items-center justify-center hover:bg-gray-50" aria-label="Decrease quantity"><Minus size={13} /></button>
                          <span className="w-9 text-center text-sm font-bold">{quantity}</span>
                          <button onClick={() => updateQuantity(product.id, Math.min(product.stockCount, quantity + 1), lineKey)} className="flex h-8 w-8 items-center justify-center hover:bg-gray-50" aria-label="Increase quantity"><Plus size={13} /></button>
                        </div>
                        <p className="font-bold text-gray-950">{formatPrice(product.price * quantity, language)}</p>
                        <button onClick={() => removeItem(product.id, lineKey)} className="rounded p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Remove item"><Trash2 size={16} /></button>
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
                <div className="flex justify-between text-gray-600"><span>{language === 'ar' ? 'الشحن' : 'Shipping'}</span><span className={shippingFee === 0 ? 'font-bold text-green-700' : 'font-bold text-gray-950'}>{shippingFee === 0 ? (language === 'ar' ? 'مجاني' : 'FREE') : `${shippingFee} EGP`}</span></div>
                {shippingFee > 0 && <p className="text-xs text-gray-500">{language === 'ar' ? 'أضف' : 'Add'} {formatPrice(SHIPPING_THRESHOLD - total, language)} {language === 'ar' ? 'للحصول على شحن مجاني' : 'more for free shipping'}</p>}
              </div>
              {shippingFee > 0 && (
                <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs">
                  <p className="font-bold text-amber-800">
                    {language === 'ar'
                      ? `أضف ${formatPrice(SHIPPING_THRESHOLD - total, language)} للشحن المجاني`
                      : `Add ${formatPrice(SHIPPING_THRESHOLD - total, language)} for free shipping`}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-amber-200">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, (total / SHIPPING_THRESHOLD) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              <div className="mt-4 flex justify-between border-t border-gray-200 pt-4 text-lg font-extrabold text-gray-950">
                <span>{language === 'ar' ? 'الإجمالي' : 'Total'}</span>
                <span>{formatPrice(grandTotal, language)}</span>
              </div>
              <Link
                href="/checkout"
                onClick={() =>
                  trackInitiateCheckout({
                    currency: 'EGP',
                    value: grandTotal,
                    items: items.map(({ product, quantity }) => ({
                      id: product.id,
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
              <p className="mt-3 text-center text-xs font-semibold text-gray-500">
                {language === 'ar'
                  ? 'الدفع عند الاستلام متاح + توصيل داخل مصر + دعم قبل وبعد الشراء.'
                  : 'Cash on delivery available + delivery across Egypt + support before and after purchase.'}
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
    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-50">
      {product.imageUrl && !failed ? (
        <img
          src={product.imageUrl}
          alt={alt}
          className="h-full w-full object-contain p-2"
          onError={() => setFailed(true)}
        />
      ) : (
        <RetailIcon name={product.icon} size={32} className="text-gray-600" />
      )}
    </div>
  );
}
