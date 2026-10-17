'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Product } from '@/types';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import SafeImage from '@/components/ui/SafeImage';
import { formatPrice } from '@/lib/format';
import { publicBrandLabel } from '@/lib/brandDisplay';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
  railContext?: boolean;
  imageLoading?: 'eager' | 'lazy';
}

function priceMicrocopy(product: Product, ar: boolean): string {
  const parent = product.categoryParent?.trim();
  switch (parent) {
    case 'Coffee Machines':
      return ar ? 'ممتاز لركن قهوة في البيت.' : 'Great for home coffee setups.';
    case 'Coffee':
      return ar ? 'يُكمل ماكينات القهوة في البيت.' : 'Pairs well with coffee machines.';
    case 'Kitchen Appliances':
      return ar ? 'أداة عملية للاستخدام اليومي.' : 'Practical daily-use appliance.';
    case 'Personal Care':
      return ar ? 'أداة عناية شخصية للاستخدام اليومي.' : 'Everyday grooming essential.';
    case 'Health Care':
      return ar ? 'جهاز صحي مفيد في المنزل.' : 'Useful home health device.';
    case 'Small Appliances':
      return ar ? 'جهاز منزلي مدمج عملي اليومية.' : 'Compact practical home essential.';
    case 'Spare Parts':
      return ar ? 'جاهز للاستبدال أو الصيانة.' : 'Replacement or maintenance-ready.';
    default:
      return ar ? 'اختيار موثوق من المتجر.' : 'Trusted storefront pick.';
  }
}

function cardContextBadges(product: Product, ar: boolean): string[] {
  const out: string[] = [];
  const mp = product.marketPrice ?? 0;
  const price = product.price ?? product.priceEGP ?? 0;
  if (mp > 0 && price > 0 && mp > price) {
    out.push(ar ? 'أفضل قيمة' : 'Best value');
  }
  switch (product.categoryParent?.trim()) {
    case 'Coffee Machines':
      out.push(ar ? 'ركن القهوة' : 'Coffee setup');
      break;
    case 'Kitchen Appliances':
      out.push(ar ? 'استخدام يومي' : 'Daily use');
      break;
    case 'Personal Care':
      out.push(ar ? 'عناية شخصية' : 'Personal care');
      break;
    case 'Health Care':
      out.push(ar ? 'صحة في المنزل' : 'Health essential');
      break;
    default:
      break;
  }
  /** Max 2 pills to reduce clutter */
  return out.slice(0, 2);
}

function CardImage({ product, alt, compact, imageLoading }: { product: Product; alt: string; compact: boolean; imageLoading?: 'eager' | 'lazy' }) {
  const h = compact ? 'h-48 md:h-52' : 'h-64 md:h-72';
  const second = product.images?.[1];
  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden border-b border-store-divider bg-white p-4 ${h}`}
    >
      {product.imageUrl ? (
        <div className="relative z-[1] h-full w-full overflow-hidden">
          <div className="relative flex h-full w-full items-center justify-center transition-transform duration-300 ease-in-out group-hover:scale-105">
            <SafeImage
              src={product.imageUrl}
              alt={alt}
              className={`h-full w-full object-contain transition-opacity duration-300 ease-in-out ${second ? 'group-hover:opacity-0' : ''}`}
              loading={imageLoading ?? 'lazy'}
            />
            {second ? (
              <SafeImage
                src={second}
                alt=""
                className="absolute inset-0 h-full w-full object-contain opacity-0 transition-opacity duration-300 ease-in-out group-hover:opacity-100"
                loading={imageLoading ?? 'lazy'}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="relative z-[1] flex h-full min-h-[7.5rem] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-store-divider/80 bg-white">
          <SafeImage
            src=""
            alt={alt}
            className="h-full w-full max-h-[150px] object-contain"
            placeholderVariant="default"
          />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-store-muted">
            Image pending
          </span>
        </div>
      )}
    </div>
  );
}

export default function ProductCard({
  product,
  compact = false,
  railContext = false,
  imageLoading,
}: ProductCardProps) {
  const { addItem } = useCart();
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const [justAdded, setJustAdded] = useState(false);
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    if (!showToast) return;
    const id = window.setTimeout(() => setShowToast(false), 3000);
    return () => window.clearTimeout(id);
  }, [showToast]);

  useEffect(() => {
    if (!justAdded) return;
    const id = window.setTimeout(() => setJustAdded(false), 3000);
    return () => window.clearTimeout(id);
  }, [justAdded]);

  const name = ar && product.nameAr ? product.nameAr : product.name;
  const category = ar && product.categoryAr ? product.categoryAr : product.category;
  const brandLine = publicBrandLabel(product.brand);
  const contactForPrice =
    product.needsPrice === true
    || /^(contact|inquiry)$/i.test(String(product.priceStrategy ?? '').trim());
  const isAvail = product.inStock || product.stockCount > 0;

  const n = product.stockCount;
  const stockLabel = !isAvail
    ? (ar ? 'غير متوفر' : 'Out of stock')
    : (ar ? 'كمية محدودة' : 'Few pieces left');

  const stockColor = !isAvail ? 'text-store-muted' : 'text-store-wood';
  const priceHint = priceMicrocopy(product, ar);
  const badges = cardContextBadges(product, ar);


  const toast =
    typeof document !== 'undefined' && showToast
      ? createPortal(
          <div
            role="status"
            className="fixed bottom-24 z-[200] w-[min(calc(100vw-2rem),19rem)] rounded-xl border border-store-divider bg-white py-3 pe-4 ps-4 shadow-[0_12px_40px_rgba(0,0,0,0.15)] end-4 animate-soft-fade max-md:start-4 max-md:end-auto md:bottom-8"
            dir={ar ? 'rtl' : 'ltr'}
          >
            <p className="font-display text-[13px] font-semibold text-store-navy">{t('toastAddedTitle')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/cart" className="inline-flex rounded-lg border border-store-navy bg-store-navy px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0a1624]">
                {t('toastViewCart')}
              </Link>
              <Link href="/checkout" className="inline-flex rounded-lg border border-store-divider px-3 py-1.5 text-[11px] font-semibold text-store-navy hover:border-store-wood hover:bg-ivory-50">
                {t('toastCheckout')}
              </Link>
            </div>
            <Link
              href="/products"
              onClick={() => setShowToast(false)}
              className="mt-2 block w-full rounded-lg border border-transparent py-1.5 text-center text-[11px] font-semibold text-store-muted hover:bg-ivory-50"
            >
              {t('continueShopping')}
            </Link>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <article
        className={`group relative flex h-full flex-col overflow-hidden rounded-lg border border-store-divider bg-white shadow-sm transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-store-wood/70 hover:shadow-[0_12px_28px_rgba(0,0,0,0.11)] ${justAdded ? 'animate-card-added-ring' : ''}`}
      >
        <Link href={`/products/${product.id}`} className="relative block overflow-hidden">
          <CardImage product={product} alt={name} compact={compact} imageLoading={imageLoading} />

          {!isAvail && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/85">
              <span className="rounded-md border border-store-navy bg-store-navy px-2 py-1 text-[11px] font-bold text-white">
                {t('outOfStock')}
              </span>
            </div>
          )}
        </Link>

        <div className="flex flex-1 flex-col p-1.5 md:p-2">
          {brandLine && (
            <p className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-store-wood/90 md:text-[9px]">
              {brandLine}
            </p>
          )}
          {badges.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {badges.map((b) => (
                <span
                  key={b}
                  className="rounded border border-store-wood/35 bg-ivory-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-store-navy md:text-[9px]"
                >
                  {b}
                </span>
              ))}
            </div>
          )}
          <p
            className={`truncate text-[9px] font-medium uppercase tracking-wide text-store-muted/80 md:text-[10px] ${brandLine ? 'mt-0.5' : badges.length ? 'mt-1' : 'mt-0.5'}`}
          >
            {category}
          </p>

          <Link
            href={`/products/${product.id}`}
            className="mt-1 line-clamp-2 min-h-[2.15rem] text-[11px] font-semibold leading-[1.18] tracking-tight text-store-navy hover:text-store-wood hover:underline md:min-h-[2.35rem] md:text-[13px]"
          >
            {name}
          </Link>

          <div className="mt-1.5 md:mt-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-display text-[1.28rem] font-extrabold tracking-tight text-store-navy md:text-[1.55rem]">
                {contactForPrice
                  ? (ar ? 'استعلام عن السعر' : 'Contact for price')
                  : formatPrice(product.price, language)}
              </span>
            </div>

            {!isAvail || (n >= 1 && n <= 3) ? (
              <p className={`mt-1.5 text-[10px] font-semibold md:mt-2 md:text-[11px] ${stockColor}`}>{stockLabel}</p>
            ) : null}
            <p className={`mt-1 text-[10px] text-store-muted md:text-[11px] ${!isAvail || (n >= 1 && n <= 3) ? '' : 'mt-1.5'}`}>
              {priceHint}
            </p>
          </div>

          <div className="mt-auto flex flex-col gap-1 border-t border-store-divider/90 pt-2 md:gap-1.5 md:pt-2.5">
            {contactForPrice ? (
              <Link
                href="/contact"
                className="w-full rounded-md border border-store-wood/50 bg-ivory-50 px-2 py-1.5 text-center text-[10px] font-semibold tracking-wide text-store-navy transition hover:border-store-wood md:text-[11px]"
              >
                {ar ? 'تواصل للطلب' : 'Contact to order'}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!isAvail) return;
                  addItem(product);
                  setJustAdded(true);
                  setShowToast(true);
                }}
                disabled={!isAvail}
                className={`w-full rounded-md border border-store-divider bg-white px-2 py-1.5 text-[10px] font-semibold tracking-wide text-store-navy transition-[background-color,transform,border-color] duration-200 hover:border-store-wood hover:bg-ivory-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 md:text-[11px] ${justAdded ? 'animate-atc-pop' : ''}`}
              >
                {!isAvail
                  ? t('outOfStock')
                  : justAdded
                    ? t('addToCartDone')
                    : t('addToCart')}
              </button>
            )}
          </div>
        </div>
      </article>
      {toast}
    </>
  );
}
