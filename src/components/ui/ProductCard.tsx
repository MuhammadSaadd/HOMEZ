'use client';

import { ORDERING_ENABLED } from '@/lib/sitePublic';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Product } from '@/types';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import ProductImage from '@/components/ui/ProductImage';
import { formatPrice } from '@/lib/format';
import { useMarketComparison } from '@/components/ui/MarketComparison';
import ProductColorDots, { useProductColors } from '@/components/ui/ProductColorDots';
import { fromColorOf } from '@/lib/productColors';
import { marketLabels, pickLabel } from '@/lib/pricing';
import { publicBrandLabel } from '@/lib/brandDisplay';
import { discountPercentOf, hasApprovedPrice, priceComingSoon, referencePriceLabel, savingOf, stockLabel, stockStateOf, validCompareAt } from '@/lib/pricing';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
  railContext?: boolean;
  imageLoading?: 'eager' | 'lazy';
  /** Preload this card's image (first row above the fold only). */
  imagePriority?: boolean;
  /** Neutral editorial tag (e.g. "Selected") shown only when there is no genuine discount badge. Never a sale claim. */
  editorialLabel?: string;
}



function CardImage({
  product,
  alt,
  compact,
  imageLoading,
  imagePriority,
  placeholderLabel,
}: {
  product: Product;
  alt: string;
  compact: boolean;
  imageLoading?: 'eager' | 'lazy';
  imagePriority?: boolean;
  placeholderLabel: string;
}) {
  const h = product.imageUrl ? (compact ? 'h-48 md:h-52' : 'h-64 md:h-72') : (compact ? 'h-36 md:h-44' : 'h-44 md:h-52');
  const brandLabel = publicBrandLabel(product.brand);
  const second = product.images?.[1];
  // The hover image is only requested for mouse users, and only once they hover.
  const [wantSecond, setWantSecond] = useState(false);
  const [secondLoaded, setSecondLoaded] = useState(false);
  return (
    <div
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && second) setWantSecond(true);
      }}
      className={`relative w-full overflow-hidden border-b border-store-divider bg-white ${h}`}
    >
      {product.imageUrl ? (
        <div className="absolute inset-4 overflow-hidden">
          <div className="relative h-full w-full transition-transform duration-300 ease-in-out motion-safe:group-hover:scale-[1.03]">
            <ProductImage
              src={product.imageUrl}
              alt={alt}
              priority={imagePriority}
              loading={imageLoading ?? 'lazy'}
              className={`object-contain transition-opacity duration-300 ease-in-out ${secondLoaded ? 'group-hover:opacity-0' : ''}`}
            />
            {second && wantSecond ? (
              <ProductImage
                src={second}
                alt=""
                loading="lazy"
                onLoad={() => setSecondLoaded(true)}
                className={`object-contain opacity-0 transition-opacity duration-300 ease-in-out ${secondLoaded ? 'group-hover:opacity-100' : ''}`}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#EFE9E0] to-[#E4DCCF] px-4 text-center" role="img" aria-label={alt}>
          {brandLabel ? <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-homex-terracotta">{brandLabel}</span> : null}
          <span className="line-clamp-2 font-display text-lg font-extrabold leading-tight tracking-tight text-store-navy md:text-xl" dir="ltr">
            {product.model || alt}
          </span>
          <span aria-hidden className="h-px w-8 bg-homex-terracotta/60" />
          <span className="text-[11px] font-medium text-store-muted">{placeholderLabel}</span>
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
  imagePriority = false,
  editorialLabel,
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
  const contactForPrice = !hasApprovedPrice(product);
  const stockState = stockStateOf(product.stockCount);
  const isAvail = stockState !== 'sold_out';
  const compareAt = contactForPrice ? null : validCompareAt(product.price, product.oldPrice);
  const discount = compareAt ? discountPercentOf(product.price, compareAt) : 0;
  // Sold in colors: the "From" price is the cheapest color in stock; its market reference is kept under that color.
  const colors = useProductColors(product.id, Boolean(product.hasVariants));
  const fromColor = fromColorOf(colors);
  // A verified retailer price is shown only when there is no homeX offer on the product.
  const market = useMarketComparison(
    product.hasVariants ? fromColor?.id : product.id,
    contactForPrice || compareAt ? undefined : product.price,
  );
  const marketText = market ? marketLabels(ar, market) : null;


  const toast =
    typeof document !== 'undefined' && showToast
      ? createPortal(
          <div
            role="status"
            className="fixed bottom-24 z-[200] w-[min(calc(100vw-2rem),19rem)] rounded-xl border border-store-divider bg-white py-3 pe-4 ps-4 shadow-card-lg end-4 animate-soft-fade max-md:start-4 max-md:end-auto md:bottom-8"
            dir={ar ? 'rtl' : 'ltr'}
          >
            <p className="font-display text-sm font-bold text-store-navy">{t('toastAddedTitle')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/cart" className="inline-flex min-h-[40px] items-center rounded-lg border border-store-petrol bg-store-petrol px-3 text-[13px] font-semibold text-white hover:bg-store-navy">
                {t('toastViewCart')}
              </Link>
              <Link href="/checkout" className="inline-flex min-h-[40px] items-center rounded-lg border border-store-divider px-3 text-[13px] font-semibold text-store-navy hover:border-store-navy/40 hover:bg-ivory-50">
                {t('toastCheckout')}
              </Link>
            </div>
            <Link
              href="/products"
              onClick={() => setShowToast(false)}
              className="mt-2 block w-full rounded-lg border border-transparent py-2 text-center text-[13px] font-semibold text-store-muted hover:bg-ivory-50"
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
        className={`group relative flex h-full flex-col overflow-hidden rounded-xl border border-store-divider bg-white transition-[box-shadow,border-color] duration-200 hover:border-store-navy/25 hover:shadow-card-hover ${justAdded ? 'animate-card-added-ring' : ''}`}
      >
        <Link href={`/products/${product.id}`} className="relative block overflow-hidden bg-ivory-50" tabIndex={-1} aria-hidden>
          <CardImage product={product} alt={name} compact={compact} imageLoading={imageLoading} imagePriority={imagePriority} placeholderLabel={ar ? 'الصورة قريبًا' : 'Photo coming soon'} />

          {discount > 0 ? (
            <span className="absolute start-2 top-2 z-[1] rounded-md bg-homex-terracotta-ink px-1.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              {ar ? `خصم ${discount}%` : `${discount}% OFF`}
            </span>
          ) : marketText ? (
            <span className="absolute start-2 top-2 z-[1] rounded-md bg-homex-terracotta-ink px-1.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              {marketText.badge}
            </span>
          ) : editorialLabel || !contactForPrice ? (
            <span className="absolute start-2 top-2 z-[1] rounded-md border border-homex-terracotta-ink/30 bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-homex-terracotta-ink">
              {editorialLabel || pickLabel(ar)}
            </span>
          ) : null}
          {!isAvail && !contactForPrice && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/85">
              <span className="rounded-md bg-store-navy px-2 py-1 text-xs font-bold text-white">
                {stockLabel('sold_out', ar)}
              </span>
            </div>
          )}
        </Link>

        <div className="flex flex-1 flex-col p-2.5 md:p-3">
          {brandLine && (
            <p className="truncate text-xs font-semibold text-store-wood">
              {brandLine}
            </p>
          )}
          <p className="mt-0.5 truncate text-xs text-store-muted">
            {category}
          </p>

          <Link
            href={`/products/${product.id}`}
            className="mt-1 line-clamp-2 min-h-[2.5rem] break-words text-[13px] font-semibold leading-tight text-store-navy underline-offset-2 hover:underline md:min-h-[2.75rem] md:text-sm"
          >
            {name}
          </Link>

          <div className="mt-1.5 md:mt-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {contactForPrice ? (
                <span className="text-sm font-semibold text-store-muted">{priceComingSoon(ar)}</span>
              ) : (
                <span className="font-display text-[1.15rem] font-extrabold tracking-tight text-store-navy md:text-[1.35rem]">
                  {product.hasVariants ? <span className="me-1 text-[11px] font-semibold text-store-muted md:text-xs">{ar ? 'يبدأ من' : 'From'}</span> : null}
                  {formatPrice(product.price, language)}
                </span>
              )}
              {compareAt ? (
                <span className="text-[11px] text-store-muted md:text-xs">
                  {referencePriceLabel(ar)}{' '}
                  <span className="font-medium line-through">{formatPrice(compareAt, language)}</span>
                </span>
              ) : null}
            </div>
            {market && marketText ? (
              <p className="mt-0.5 text-[11px] text-store-muted md:text-xs">
                {marketText.market} <span className="line-through">{formatPrice(market.retailerPrice, language)}</span>
                <span className="block font-semibold text-homex-terracotta-ink">{marketText.save(formatPrice(market.difference, language))}</span>
              </p>
            ) : null}
            {compareAt ? (
              <p className="mt-0.5 text-[11px] font-semibold text-homex-terracotta-ink md:text-xs">
                {ar ? `وفر ${formatPrice(savingOf(product.price, compareAt), language)}` : `Save ${formatPrice(savingOf(product.price, compareAt), language)}`}
              </p>
            ) : null}

            {colors && !contactForPrice ? (
              <ProductColorDots colors={colors} href={product.id} fallbackPrice={product.price} language={language} />
            ) : null}

            {stockState === 'in_stock' || contactForPrice ? null : (
              <p className={`mt-1.5 text-xs font-semibold ${isAvail ? 'text-homex-terracotta-ink' : 'text-store-muted'}`}>
                {stockLabel(stockState, ar)}
              </p>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-1.5 pt-3">
            {contactForPrice || !ORDERING_ENABLED ? null : product.hasVariants && isAvail ? (
              // Sold in colors: the color is chosen on the product page.
              <Link
                href={`/products/${product.id}`}
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-store-petrol bg-white px-2 text-[13px] font-semibold text-store-petrol transition-colors duration-200 hover:bg-ivory-50"
              >
                {ar ? 'اختر اللون' : 'Choose color'}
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
                aria-label={isAvail && !justAdded ? `${t('addToCart')}: ${name}` : undefined}
                className={`min-h-[40px] w-full rounded-lg border border-store-petrol bg-store-petrol px-2 text-[13px] font-semibold text-white transition-colors duration-200 hover:bg-store-navy active:scale-[0.98] disabled:cursor-not-allowed disabled:border-store-divider disabled:bg-gray-100 disabled:text-store-muted disabled:active:scale-100 ${justAdded ? 'animate-atc-pop' : ''}`}
              >
                {!isAvail
                  ? stockLabel('sold_out', ar)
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
