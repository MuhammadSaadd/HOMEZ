'use client';

import { CONTACT_FORM_ENABLED, ORDERING_ENABLED, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';
import { RETURN_POLICY_HREF, returnsLinkLabel, returnsSummary } from '@/lib/returnsPolicy';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  BadgeCheck,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Headphones,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Star,
  Zap,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import ProductCard from '@/components/ui/ProductCard';
import ProductImage from '@/components/ui/ProductImage';
import RetailIcon from '@/components/ui/RetailIcon';
import SupportBeforeBuy from '@/components/ui/SupportBeforeBuy';
import { supabase } from '@/lib/supabase';
import { normalizeProduct } from '@/lib/storefront';
import { Product, ProductVariant } from '@/types';
import { formatPrice } from '@/lib/format';
import { trackAddToCart, trackViewContent } from '@/lib/analytics';
import { HOMEPAGE_PRODUCT_SELECT } from '@/lib/homepageMerchandising';
import { PDP_PUBLIC_PRODUCT_SELECT, VARIANT_PUBLIC_SELECT } from '@/lib/publicCatalogSelect';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { discountPercentOf, hasApprovedPrice, priceComingSoon, referencePriceLabel, stockLabel, stockStateOf, validCompareAt } from '@/lib/pricing';
import { derivePairWellFromPool } from '@/lib/bundleSuggestions';
import { publicBrandLabel } from '@/lib/brandDisplay';
import { isCoffeeBeansOrCapsulesProduct, isCoffeeMachineProduct } from '@/lib/catalog/bundlePairs';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';
import { BRAND_NAME, SITE_URL } from '@/lib/brand';
import JsonLd from '@/components/seo/JsonLd';
import MarketComparison from '@/components/ui/MarketComparison';
import ServiceState from '@/components/ui/ServiceState';


/** Route segment `/products/[id]` uses UUID ids in-app; allow optional `slug` match for canonical URLs / deep links. */
const PDP_ROUTE_SEGMENT_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Tab = 'description' | 'specs';

interface ProductReview {
  id: string;
  customer_name: string | null;
  rating: number | null;
  comment: string | null;
  created_at: string | null;
}

type VariantRow = Record<string, unknown>;

function pdpBundleHeading(product: Product, ar: boolean): string {
  const parent = product.categoryParent?.trim();
  if (parent === 'Coffee Machines' || isCoffeeMachineProduct(product)) {
    return ar ? 'أكمل ركن القهوة في بيتك' : 'Complete your coffee setup';
  }
  if (parent === 'Coffee' || isCoffeeBeansOrCapsulesProduct(product)) {
    return ar ? 'يتناسب مع' : 'Pairs well with';
  }
  if (parent === 'Kitchen Appliances') {
    return ar ? 'مقترَحات لمطبخك' : 'Goes well with these kitchen picks';
  }
  return ar ? 'قد يهمك أيضاً' : 'You might also like';
}

function asString(row: VariantRow, key: string) {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

function asNumber(row: VariantRow, key: string) {
  const value = row[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asBoolean(row: VariantRow, key: string) {
  const value = row[key];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value > 0;
  return true;
}

function normalizeVariant(row: VariantRow): ProductVariant {
  const images = Array.isArray(row.images)
    ? (row.images as unknown[]).filter((u): u is string => typeof u === 'string' && Boolean(u.trim()))
    : [];
  return {
    id: asString(row, 'id'),
    productId: asString(row, 'product_id'),
    variantName: asString(row, 'variant_name') || 'Variant',
    variantNameAr: asString(row, 'variant_name_ar') || undefined,
    color: asString(row, 'color') || undefined,
    colorAr: asString(row, 'color_ar') || undefined,
    sku: asString(row, 'sku') || undefined,
    images,
    sortOrder: asNumber(row, 'sort_order'),
    size: asString(row, 'size') || undefined,
    capacity: asString(row, 'capacity') || undefined,
    price: 'price' in row && row.price !== null ? asNumber(row, 'price') : undefined,
    oldPrice: Number(row.old_price_egp) > 0 ? Number(row.old_price_egp) : undefined,
    stock: asNumber(row, 'stock'),
    image: asString(row, 'image') || undefined,
    isActive: asBoolean(row, 'is_active'),
    createdAt: asString(row, 'created_at') || undefined,
  };
}

/** Color label in the active language (Arabic falls back to English when no Arabic label is set). */
function variantLabelOf(variant: ProductVariant, ar: boolean): string {
  const en = variant.color || variant.variantName || [variant.size, variant.capacity].filter(Boolean).join(' / ');
  return ar ? variant.colorAr || variant.variantNameAr || en : en;
}

/** Initial color: the one in the URL (?variant=, used by redirects from old per-color product URLs), else the first in stock. */
function initialVariantId(variants: ProductVariant[]): string {
  const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('variant') : null;
  if (fromUrl && variants.some((v) => v.id === fromUrl)) return fromUrl;
  return (variants.find((v) => v.stock > 0) ?? variants[0])?.id ?? '';
}

/** Catalogue text may carry both languages as "English|العربية"; show the active one (single-language text is unchanged). */
function pickLang(text: string, language: string): string {
  const i = text.indexOf('|');
  if (i < 0) return text;
  return (language === 'ar' ? text.slice(i + 1) : text.slice(0, i)).trim();
}

export default function ProductDetailPage() {
  // Client page: Next 15 passes params as a Promise; read the route segment from the router instead.
  const params = { id: String(useParams<{ id: string }>()?.id ?? '') };
  const { addItem } = useCart();
  const { language, t } = useLanguage();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedStrip, setRelatedStrip] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('description');
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [bundlePicks, setBundlePicks] = useState<Product[]>([]);

  useEffect(() => {
    let active = true;

    async function loadProductPage() {
      setLoading(true);

      const segment = params.id.trim();
      const pdpListingBase = () =>
        supabase
          .from('products')
          .select(PDP_PUBLIC_PRODUCT_SELECT)
          .eq('is_active', true)
          .eq('client_approved', true);

      let productData: Record<string, unknown> | null = null;
      let productError: { message: string; code?: string } | null = null;

      if (PDP_ROUTE_SEGMENT_UUID_RE.test(segment)) {
        const byOr = await pdpListingBase().or(`id.eq.${segment},slug.eq.${segment}`).maybeSingle();
        productData = (byOr.data ?? null) as Record<string, unknown> | null;
        productError = byOr.error;
        const code = typeof byOr.error?.code === 'string' ? byOr.error.code : '';
        const msg = typeof byOr.error?.message === 'string' ? byOr.error.message : '';
        const missingSlugColumn =
          !productData
          && byOr.error
          && (code === '42703' || /does not exist|column .* slug/i.test(msg));
        if (missingSlugColumn) {
          const byIdOnly = await pdpListingBase().eq('id', segment).maybeSingle();
          productData = (byIdOnly.data ?? null) as Record<string, unknown> | null;
          productError = byIdOnly.error;
        }
      } else {
        const bySlug = await pdpListingBase().eq('slug', segment).maybeSingle();
        productData = (bySlug.data ?? null) as Record<string, unknown> | null;
        productError = bySlug.error;
      }

      if (!active) return;

      if (productError || !productData || !rowIsStorefrontPublicVisible(productData as Record<string, unknown>)) {
        if (productError && process.env.NODE_ENV !== 'production') {
          console.warn(`Failed to load product ${segment}:`, productError.message);
        }
        /* A failed request is "unavailable", not "not found" (PGRST116 = no row for .single()). */
        setLoadFailed(Boolean(productError) && productError?.code !== 'PGRST116');
        setProduct(null);
        setRelatedStrip([]);
        setBundlePicks([]);
        setReviews([]);
        setVariants([]);
        setSelectedVariantId('');
        setGalleryImages([]);
        setLoading(false);
        return;
      }

      const rowIdRaw = (productData as { id?: unknown }).id;
      const resolvedProductId = typeof rowIdRaw === 'string' && rowIdRaw.trim().length ? rowIdRaw.trim() : '';

      if (!resolvedProductId) {
        setProduct(null);
        setRelatedStrip([]);
        setBundlePicks([]);
        setReviews([]);
        setVariants([]);
        setSelectedVariantId('');
        setGalleryImages([]);
        setLoading(false);
        return;
      }

      const [{ data: reviewsData, error: reviewsError }, { data: variantsData, error: variantsError }, { data: productImagesData, error: productImagesError }] =
        await Promise.all([
          supabase
            .from('product_reviews')
            .select('id, customer_name, rating, comment, created_at')
            .eq('product_id', resolvedProductId)
            // is_approved is not a granted column; the reviews_public_read RLS policy already limits rows to approved ones.
            .order('created_at', { ascending: false }),
          supabase
            .from('product_variants')
            .select(VARIANT_PUBLIC_SELECT)
            .eq('product_id', resolvedProductId)
            .eq('is_active', true)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
          supabase
            .from('product_images')
            .select('image_url, sort_order')
            .eq('product_id', resolvedProductId)
            .order('sort_order', { ascending: true }),
        ]);

      if (reviewsError) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('Product reviews unavailable:', reviewsError.message);
        }
        setReviews([]);
      } else {
        setReviews((reviewsData ?? []) as ProductReview[]);
      }

      if (variantsError) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('Product variants unavailable:', variantsError.message);
        }
        setVariants([]);
        setSelectedVariantId('');
      } else {
        const nextVariants = ((variantsData ?? []) as unknown as VariantRow[]).map(normalizeVariant);
        setVariants(nextVariants);
        setSelectedVariantId(initialVariantId(nextVariants));
      }

      if (productImagesError) {
        const code = (productImagesError as { code?: string }).code;
        if (code !== '42P01' && process.env.NODE_ENV !== 'production') {
          console.warn('Product images unavailable:', productImagesError.message);
        }
        setGalleryImages([]);
      } else {
        const gallery = ((productImagesData ?? []) as { image_url?: string | null }[])
          .map((row) => (typeof row.image_url === 'string' ? row.image_url.trim() : ''))
          .filter(Boolean);
        setGalleryImages(Array.from(new Set(gallery)));
      }

      const mainProduct = sanitizeProductForPublic(
        normalizeProduct(productData as unknown as Record<string, unknown>),
      );
      setProduct(mainProduct);

      const [poolResult, relatedResult] = await Promise.all([
        supabase
          .from('products')
          .select(HOMEPAGE_PRODUCT_SELECT)
          .eq('is_active', true)
          .eq('client_approved', true)
          .neq('id', resolvedProductId)
          .order('created_at', { ascending: false })
          .limit(96),
        supabase
          .from('products')
          .select(HOMEPAGE_PRODUCT_SELECT)
          .eq('is_active', true)
          .eq('client_approved', true)
          .neq('id', resolvedProductId)
          .eq('category_slug', mainProduct.categorySlug)
          .order('id', { ascending: true })
          .limit(8),
      ]);

      if (!active) return;

      let poolNormalized: Product[] = [];
      if (!poolResult.error) {
        poolNormalized = ((poolResult.data ?? []) as unknown as Record<string, unknown>[]).map((row) =>
          sanitizeProductForPublic(normalizeProduct(row)),
        );
      } else if (process.env.NODE_ENV !== 'production') {
        console.warn('Product pairwell pool unavailable:', poolResult.error.message);
      }

      if (!relatedResult.error) {
        const relNorm = ((relatedResult.data ?? []) as unknown as Record<string, unknown>[]).map((row) =>
          sanitizeProductForPublic(normalizeProduct(row)),
        );
        const safePool = poolNormalized.filter((item) =>
          item.id !== resolvedProductId
          && item.hidden !== true
          && item.visible !== false
          && item.clientApproved !== false
          ,
        );
        const seenRelated = new Set<string>();
        const priorityRelated = [
          ...relNorm.filter((item) => item.categorySlug === mainProduct.categorySlug),
          ...safePool.filter((item) => item.categoryParent === mainProduct.categoryParent || item.category === mainProduct.category),
          ...safePool.filter((item) => item.brand && item.brand === mainProduct.brand),
          ...safePool.filter((item) => item.isBestSeller || item.isFeatured || item.featuredHomepage),
          ...safePool,
        ].filter((item) => {
          if (item.id === resolvedProductId || seenRelated.has(item.id)) return false;
          seenRelated.add(item.id);
          return true;
        });
        setRelatedStrip(priorityRelated.slice(0, 4));
      } else {
        setRelatedStrip([]);
        if (process.env.NODE_ENV !== 'production') {
          console.warn('Related products unavailable:', relatedResult.error.message);
        }
      }

      const { data: ownBundleRows, error: ownBundleError } = await supabase
        .from('bundle_items')
        .select('bundle_id')
        .eq('product_id', resolvedProductId);

      let fromBundle: Product[] = [];
      if (ownBundleError) {
        const code = (ownBundleError as { code?: string }).code;
        if (code !== '42P01' && process.env.NODE_ENV !== 'production') {
          console.warn('Bundle items unavailable:', ownBundleError.message);
        }
      } else {
        const bundleIds = Array.from(
          new Set(((ownBundleRows ?? []) as Array<{ bundle_id?: string | null }>).map((r) => r.bundle_id).filter(Boolean)),
        ) as string[];
        if (bundleIds.length > 0) {
          const { data: bundleRows } = await supabase
            .from('bundle_items')
            .select('product_id,bundle_id')
            .in('bundle_id', bundleIds);
          const relatedIds = Array.from(
            new Set(((bundleRows ?? []) as Array<{ product_id?: string | null }>).map((r) => r.product_id).filter((bid) => !!bid && bid !== resolvedProductId)),
          ) as string[];
          if (relatedIds.length > 0) {
            const { data: bundleProductRows } = await supabase
              .from('products')
              .select(HOMEPAGE_PRODUCT_SELECT)
              .eq('is_active', true)
              .eq('client_approved', true)
              .not('price', 'is', null)
              .not('image', 'is', null)
              .in('id', relatedIds)
              .limit(4);
            fromBundle = ((bundleProductRows ?? []) as unknown as Record<string, unknown>[])
              .map((row) => sanitizeProductForPublic(normalizeProduct(row)))
              .filter((item) => relatedIds.includes(item.id))
              .slice(0, 8);
          }
        }
      }

      if (!active) return;

      const derived = derivePairWellFromPool(mainProduct, poolNormalized);
      const picks = (fromBundle.length > 0 ? fromBundle : derived).slice(0, 4);
      setBundlePicks(picks);

      setLoading(false);
    }

    void loadProductPage();

    return () => {
      active = false;
    };
  }, [params.id, reloadKey]);

  useEffect(() => {
    setGalleryIdx(0);
  }, [selectedVariantId, params.id, product?.id]);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>('[data-gallery-thumb-active="true"]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Only scroll the strip sideways; never move the page when the strip is off-screen.
    if (r.top >= 0 && r.bottom <= window.innerHeight) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [galleryIdx]);

  const related = useMemo(() => {
    if (!product) return [];
    return relatedStrip.filter((item) => item.id !== product.id).slice(0, 4);
  }, [product, relatedStrip]);

  /** Only use approved-review ratings for stars — never product.catalog rating as social proof */
  const approvedReviewAverage = useMemo(() => {
    if (reviews.length === 0) return null;
    const ratings = reviews.map((r) => Number(r.rating)).filter((n) => Number.isFinite(n) && n > 0);
    if (ratings.length === 0) return null;
    return ratings.reduce((a, b) => a + b, 0) / ratings.length;
  }, [reviews]);

  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId) ?? null;
  const displayPriceForTracking = selectedVariant?.price ?? product?.price ?? 0;

  useEffect(() => {
    if (!product) return;
    trackViewContent({
      product_id: product.id,
      sku: product.sku,
      product_name: product.name,
      category: product.category,
      price: displayPriceForTracking,
      currency: 'EGP',
      value: displayPriceForTracking,
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
    });
  }, [displayPriceForTracking, product]);

  if (loading && !product) {
    return (
      <div className="container-main py-10 animate-soft-fade">
        <div className="grid gap-6 border border-store-divider bg-white p-4 md:grid-cols-[1fr_1fr] md:p-6 lg:gap-10">
          <div className="h-[360px] rounded-lg skeleton-shimmer md:h-[520px]" />
          <div className="space-y-4">
            <div className="h-4 w-32 rounded skeleton-shimmer" />
            <div className="h-10 w-5/6 rounded skeleton-shimmer" />
            <div className="h-6 w-1/3 rounded skeleton-shimmer" />
            <div className="h-20 rounded-lg skeleton-shimmer" />
            <div className="h-12 w-full rounded-lg skeleton-shimmer" />
            <div className="h-12 w-full rounded-lg skeleton-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container-main py-16">
        {loadFailed ? (
          <ServiceState
            kind="unavailable"
            title={language === 'ar' ? 'تعذّر تحميل هذا المنتج' : 'This product can’t be loaded right now'}
            onRetry={() => {
              setLoading(true);
              setLoadFailed(false);
              setReloadKey((k) => k + 1);
            }}
          />
        ) : (
          <ServiceState
            kind="empty"
            title={language === 'ar' ? 'المنتج غير موجود' : 'Product not found'}
            body={language === 'ar' ? 'ربما لم يعد هذا المنتج متاحًا. تصفح المنتجات المتوفرة.' : 'This product may no longer be available. Browse what’s in stock instead.'}
            action={{ href: '/products', label: t('products') }}
          />
        )}
      </div>
    );
  }

  const name = language === 'ar' && product.nameAr ? product.nameAr : product.name;
  const category = language === 'ar' && product.categoryAr ? product.categoryAr : product.category;
  const shortDescription = language === 'ar' && product.shortDescriptionAr ? product.shortDescriptionAr : product.shortDescription;
  const description = language === 'ar' && product.descriptionAr ? product.descriptionAr : product.description;
  const displayPrice = selectedVariant?.price ?? product.price;
  const displayStock = selectedVariant ? selectedVariant.stock : product.stockCount;
  const contactForPrice = !hasApprovedPrice({ ...product, price: displayPrice });
  // Each color has its own "was" price; a product without colors uses the product's.
  const comparePrice = contactForPrice
    ? null
    : selectedVariant
      ? validCompareAt(displayPrice, selectedVariant.oldPrice)
      : displayPrice === product.price ? validCompareAt(displayPrice, product.oldPrice) : null;
  const discountPercent = comparePrice ? discountPercentOf(displayPrice, comparePrice) : 0;
  // Sold in colors but the colors did not load (network/database error): a line without a color cannot be ordered,
  // so hide the order buttons and say so instead of letting "Add to cart" do nothing.
  const colorsUnavailable = Boolean(product.hasVariants) && variants.length === 0;
  const buttonsOff = contactForPrice || !ORDERING_ENABLED || colorsUnavailable;
  const galleryPoolOrdered = Array.from(
    new Set(
      [product.imageUrl, ...(galleryImages ?? []), ...(product.images ?? [])].filter(
        (url): url is string => typeof url === 'string' && !!url.trim(),
      ),
    ),
  );
  // A color with its own photos shows only those; otherwise the product gallery.
  const variantGallery = selectedVariant
    ? Array.from(new Set([selectedVariant.image, ...(selectedVariant.images ?? [])].filter(
      (url): url is string => typeof url === 'string' && !!url.trim(),
    )))
    : [];
  const activeGallery = variantGallery.length ? variantGallery : galleryPoolOrdered;
  const galleryForNav = activeGallery.length > 1 ? activeGallery : null;
  const thumbCount = galleryForNav?.length ?? 0;
  const safeGalleryIdx = thumbCount ? ((galleryIdx % thumbCount) + thumbCount) % thumbCount : 0;
  const lineImage =
    (galleryForNav ? galleryForNav[safeGalleryIdx] : activeGallery[0]) ?? product.imageUrl ?? undefined;
  const displayStockState = stockStateOf(displayStock);
  const isDisplayInStock = displayStockState !== 'sold_out';
  const savingsEGP = comparePrice ? comparePrice - displayPrice : 0;
  const shelfBrand = publicBrandLabel(product.brand);
  const shelfStockFew = displayStockState === 'last_one';
  const shelfStockLabel = stockLabel(displayStockState, language === 'ar');
  const hasDescription = Boolean(description?.trim());
  const shownTabs: Tab[] = hasDescription ? ['description', 'specs'] : ['specs'];
  const effectiveTab: Tab = activeTab === 'description' && !hasDescription ? 'specs' : activeTab;
  const canonicalUrl = `${SITE_URL}/products/${product.id}`;
  const jsonLdImages =
    galleryPoolOrdered.length > 0
      ? galleryPoolOrdered.slice(0, 8)
      : lineImage
        ? [lineImage]
        : [];
  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: jsonLdImages.length ? jsonLdImages : undefined,
    description: (product.shortDescription || product.description || `${product.name} — ${product.category ?? 'Appliance'}`).replace(/\s+/g, ' ').trim().slice(0, 8000),
    brand: shelfBrand ? { '@type': 'Brand', name: shelfBrand } : undefined,
    category: product.category,
    ...(contactForPrice
      ? {}
      : {
          offers: {
            '@type': 'Offer',
            priceCurrency: 'EGP',
            price: String(displayPrice),
            availability: isDisplayInStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: canonicalUrl,
          },
        }),
  };
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Products', item: `${SITE_URL}/products` },
      {
        '@type': 'ListItem',
        position: 3,
        name: product.category || 'Category',
        item: `${SITE_URL}/products?category=${encodeURIComponent(product.categorySlug)}`,
      },
      { '@type': 'ListItem', position: 4, name: product.name, item: canonicalUrl },
    ],
  };

  function handleAddToCart() {
    if (!product || contactForPrice || !isDisplayInStock) return;
    const cartProduct = buildCartProduct();
    addItem(cartProduct, quantity, buildCartOptions());
    trackAddToCart({
      product_id: cartProduct.id,
      sku: cartProduct.sku,
      product_name: cartProduct.name,
      category: cartProduct.category,
      price: displayPrice,
      quantity,
      currency: 'EGP',
      value: displayPrice * quantity,
      content_ids: [cartProduct.id],
      content_name: cartProduct.name,
      content_type: 'product',
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2200);
  }

  function getVariantLabel(ar = language === 'ar') {
    return selectedVariant ? variantLabelOf(selectedVariant, ar) : '';
  }

  function buildCartOptions() {
    if (!product || !selectedVariant) return undefined;
    const variantLabel = getVariantLabel();
    return {
      cartKey: `${product.id}::variant::${selectedVariant.id}`,
      variantId: selectedVariant.id,
      variantLabel: variantLabel || undefined,
    };
  }

  function buildCartProduct(): Product {
    if (!selectedVariant) return product!;
    const suffix = getVariantLabel(false);
    const suffixAr = getVariantLabel(true);
    return {
      ...product!,
      id: product!.id,
      sku: selectedVariant.sku || product!.sku,
      name: suffix ? `${product!.name} - ${suffix}` : product!.name,
      name_en: suffix ? `${product!.name_en} - ${suffix}` : product!.name_en,
      nameAr: suffixAr ? `${product!.nameAr ?? product!.name} - ${suffixAr}` : product!.nameAr,
      name_ar: suffixAr ? `${product!.name_ar ?? product!.name_en} - ${suffixAr}` : product!.name_ar,
      price: displayPrice,
      priceEGP: displayPrice,
      stockCount: displayStock,
      inStock: isDisplayInStock,
      imageUrl: lineImage,
    };
  }

  return (
    <div className="animate-soft-fade bg-store-ivory py-4 pb-28 md:py-6 md:pb-10">
      <JsonLd data={productJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <div className="container-main">
        <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-gray-500 md:mb-5">
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <Link href="/products" className="hover:text-brand-700">{t('products')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <Link href={`/products?category=${product.categorySlug}`} className="hover:text-brand-700">{category}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <span className="max-w-[220px] truncate font-semibold text-gray-950">{name}</span>
        </nav>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 border border-store-divider bg-white p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6 md:p-6 lg:gap-10">
          {/* minmax(0,1fr): a long thumbnail strip must scroll inside its column, not widen the grid track
              (an auto-width track pushed the main image off-screen on phones). */}
          <div className="min-w-0 md:sticky md:top-32 md:self-start">
            <div className="border border-store-divider bg-white">
              <div
                key={lineImage}
                className="group animate-soft-fade relative flex min-h-[min(56vw,380px)] items-center justify-center overflow-hidden bg-white p-5 transition-all duration-300 md:min-h-[480px] md:p-8"
                onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
                onTouchEnd={(e) => {
                  const g = galleryForNav;
                  if (!g || g.length < 2 || touchStartX == null) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                  const delta = endX - touchStartX;
                  if (Math.abs(delta) < 30) return;
                  if (delta > 0) setGalleryIdx((prev) => (prev - 1 + g.length) % g.length);
                  else setGalleryIdx((prev) => (prev + 1) % g.length);
                  setTouchStartX(null);
                }}
              >
                {lineImage ? (
                  <div className="relative h-[min(56vw,380px)] w-full md:h-[460px]">
                    <ProductImage
                      src={lineImage}
                      alt={name}
                      priority
                      className="object-contain transition-transform duration-300 ease-in-out motion-safe:group-hover:scale-[1.2]"
                    />
                  </div>
                ) : (
                  <RetailIcon name={product.icon} size={100} className="text-store-muted" />
                )}
                {galleryForNav && galleryForNav.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setGalleryIdx((prev) => (prev - 1 + galleryForNav.length) % galleryForNav.length)}
                      className="absolute start-3 top-1/2 z-[2] -translate-y-1/2 rounded-lg border border-store-divider bg-white/90 p-2 text-store-navy shadow-sm transition hover:border-store-wood"
                      aria-label={language === 'ar' ? 'الصورة السابقة' : 'Previous image'}
                    >
                      <ChevronLeft size={16} className="rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGalleryIdx((prev) => (prev + 1) % galleryForNav.length)}
                      className="absolute end-3 top-1/2 z-[2] -translate-y-1/2 rounded-lg border border-store-divider bg-white/90 p-2 text-store-navy shadow-sm transition hover:border-store-wood"
                      aria-label={language === 'ar' ? 'الصورة التالية' : 'Next image'}
                    >
                      <ChevronRight size={16} className="rtl:rotate-180" />
                    </button>
                  </>
                )}
                {discountPercent > 0 && (
                  <span className="absolute start-3 top-3 z-[1] rounded-md bg-homex-terracotta-ink px-2.5 py-1 text-xs font-bold text-white">
                    {language === 'ar' ? `خصم ${discountPercent}%` : `${discountPercent}% OFF`}
                  </span>
                )}
                {!isDisplayInStock && !contactForPrice && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/70">
                    <span className="bg-brand-800 px-4 py-2 text-sm font-bold text-white">{stockLabel('sold_out', language === 'ar')}</span>
                  </div>
                )}
              </div>
              {galleryForNav && (
                <div className="border-t border-store-divider bg-white p-3">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-store-muted">
                    {language === 'ar' ? 'صور المنتج' : 'Product images'}
                  </p>
                  <div className="-mx-1 flex gap-2 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:thin] [-webkit-overflow-scrolling:touch] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0">
                    {galleryForNav.map((url, i) => (
                      <button
                        key={`${url}-${i}`}
                        type="button"
                        onClick={() => setGalleryIdx(i)}
                        data-gallery-thumb-active={i === safeGalleryIdx ? 'true' : undefined}
                        aria-current={i === safeGalleryIdx ? 'true' : undefined}
                        className={`relative h-14 w-14 shrink-0 overflow-hidden border-2 bg-white transition-colors ${
                          i === safeGalleryIdx ? 'border-store-navy' : 'border-store-divider hover:border-store-wood/50'
                        }`}
                        aria-label={language === 'ar' ? `صورة ${i + 1}` : `Image ${i + 1}`}
                      >
                        <div className="absolute inset-1">
                          <ProductImage src={url} alt="" className="object-contain" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold text-store-wood">{category}</p>
            {shelfBrand ? (
              <p className="mb-2 text-xs font-semibold tracking-wide text-store-muted">{shelfBrand}</p>
            ) : null}
            <h1 className="font-display text-2xl font-semibold leading-tight text-store-ink md:text-3xl">{name}</h1>
            {(selectedVariant?.sku || product.sku) && (
              <p className="mt-1 font-mono text-xs text-store-muted">
                SKU: <span dir="ltr">{selectedVariant?.sku || product.sku}</span>
              </p>
            )}

            <div className="my-5 rounded-xl border border-store-divider bg-ivory-50 p-4">
              <div className="flex flex-wrap items-baseline gap-3">
                {contactForPrice ? (
                  <span className="text-2xl font-bold tracking-tight text-store-navy">{priceComingSoon(language === 'ar')}</span>
                ) : (
                  <>
                    <span className="text-3xl font-extrabold tracking-tight text-store-navy">{formatPrice(displayPrice, language)}</span>
                    {comparePrice ? (
                      <span className="text-sm text-store-muted">
                        {referencePriceLabel(language === 'ar')}{' '}
                        <span className="text-base font-medium line-through">{formatPrice(comparePrice, language)}</span>
                      </span>
                    ) : null}
                    {discountPercent > 0 && (
                      <span className="rounded bg-homex-terracotta-ink px-2 py-0.5 text-xs font-bold text-white">
                        {language === 'ar' ? `خصم ${discountPercent}%` : `${discountPercent}% OFF`}
                      </span>
                    )}
                  </>
                )}
              </div>
              {!contactForPrice && savingsEGP > 0 && (
                <p className="mt-1 text-sm font-semibold text-store-wood">
                  {language === 'ar' ? `وفر ${formatPrice(savingsEGP, language)}` : `Save ${formatPrice(savingsEGP, language)}`}
                </p>
              )}
              {!contactForPrice && !comparePrice && (selectedVariant || displayPrice === product.price) ? (
                // Market comparisons are kept per color (the listing was checked for that color's model).
                <MarketComparison productId={selectedVariant?.id ?? product.id} price={displayPrice} />
              ) : null}
              {contactForPrice ? (
                <p className="mt-3 text-sm font-semibold text-store-muted">
                  {language === 'ar' ? 'غير متاح للطلب حاليًا' : 'Not available to order yet'}
                </p>
              ) : (
                <p
                  className={`mt-3 text-sm font-semibold ${
                    !isDisplayInStock ? 'text-store-muted' : shelfStockFew ? 'text-homex-terracotta-ink' : 'text-emerald-800'
                  }`}
                >
                  {shelfStockLabel}
                </p>
              )}
              {(() => {
                const ar = language === 'ar';
                const ret = returnsSummary(ar);
                const warranty = product.warrantyText?.trim();
                const row = 'flex items-start gap-2.5';
                const icon = 'mt-0.5 shrink-0 text-homex-terracotta';
                return (
                  <section aria-label={ar ? 'الشراء بثقة' : 'Buy with confidence'} className="mt-4 rounded-xl border border-store-divider/80 bg-ivory-50/70 p-3.5 text-xs text-store-ink md:text-sm">
                    <ul className="space-y-2.5">
                      {!buttonsOff && (
                        <li className={row}>
                          <Banknote size={16} className={icon} aria-hidden />
                          <span><strong className="font-semibold text-store-navy">{ar ? 'الدفع عند الاستلام' : 'Cash on delivery'}</strong>{ar ? ' · لا دفع مقدم، ونتصل بك لتأكيد الطلب' : ' · no upfront payment; we call to confirm your order'}</span>
                        </li>
                      )}
                      <li className={row}>
                        <RotateCcw size={16} className={icon} aria-hidden />
                        <span>
                          <strong className="font-semibold text-store-navy">{ret.title}</strong> · {ret.detail}.{' '}
                          <Link href={RETURN_POLICY_HREF} className="font-semibold text-store-navy underline underline-offset-2 hover:text-store-wood">{returnsLinkLabel(ar)}</Link>
                        </span>
                      </li>
                      <li className={row}>
                        <BadgeCheck size={16} className={icon} aria-hidden />
                        <span><strong className="font-semibold text-store-navy">{ar ? 'منتج أصلي' : 'Original brand product'}</strong>{product.model ? (ar ? ` · الموديل ${product.model}` : ` · model ${product.model}`) : ''}</span>
                      </li>
                      {warranty ? (
                        <li className={row}>
                          <ShieldCheck size={16} className={icon} aria-hidden />
                          <span><strong className="font-semibold text-store-navy">{ar ? 'الضمان' : 'Warranty'}</strong> · {warranty}</span>
                        </li>
                      ) : null}
                      <li className={row}>
                        <Headphones size={16} className={icon} aria-hidden />
                        <span>
                          <strong className="font-semibold text-store-navy">{ar ? 'اسألنا قبل الشراء' : 'Questions before you buy?'}</strong>{' '}
                          {storePhoneHref() ? <a href={storePhoneHref() ?? undefined} dir="ltr" className="font-semibold underline underline-offset-2">{STORE_PHONE_DISPLAY}</a> : null}
                          {WHATSAPP_CHAT_URL ? <>{' · '}<a href={WHATSAPP_CHAT_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">WhatsApp</a></> : null}
                          {CONTACT_FORM_ENABLED ? <>{' · '}<Link href="/contact" className="font-semibold underline underline-offset-2">{ar ? 'راسلنا' : 'Message us'}</Link></> : null}
                        </span>
                      </li>
                    </ul>
                  </section>
                );
              })()}
            </div>


            {reviews.length === 0 ? (
              <p className="text-sm text-store-muted">{language === 'ar' ? 'لا توجد تقييمات بعد' : 'No reviews yet'}</p>
            ) : approvedReviewAverage != null ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-store-muted">
                <div className="flex items-center gap-0.5" aria-hidden>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      size={14}
                      className={
                        index < Math.round(approvedReviewAverage) ? 'fill-amber-400/90 text-amber-500' : 'fill-gray-200 text-gray-200'
                      }
                    />
                  ))}
                </div>
                <span className="font-semibold text-store-ink">{approvedReviewAverage.toFixed(1)}</span>
                <span>({reviews.length})</span>
              </div>
            ) : (
              <p className="text-sm text-store-muted">
                {language === 'ar'
                  ? `${reviews.length} تقييم معتمد`
                  : `${reviews.length} approved review${reviews.length > 1 ? 's' : ''}`}
              </p>
            )}

            {colorsUnavailable && !contactForPrice && ORDERING_ENABLED && (
              <div className="mt-5 border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900" role="status">
                {language === 'ar'
                  ? 'تعذّر تحميل الألوان المتاحة. حدّث الصفحة لاختيار اللون والطلب.'
                  : 'The available colors could not be loaded. Refresh the page to choose a color and order.'}
                <button type="button" onClick={() => window.location.reload()} className="ms-2 underline">
                  {language === 'ar' ? 'تحديث' : 'Refresh'}
                </button>
              </div>
            )}

            {variants.length > 0 && (
              <div className="mt-5 border border-store-divider bg-white p-4">
                <p className="mb-3 text-sm font-bold text-gray-900">
                  {variants.every((v) => v.color)
                    ? (language === 'ar' ? 'اختر اللون' : 'Choose color')
                    : (language === 'ar' ? 'اختر الخيار' : 'Choose variant')}
                  {selectedVariant ? <span className="ms-2 font-semibold text-store-muted">{getVariantLabel()}</span> : null}
                </p>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={language === 'ar' ? 'اللون' : 'Color'}>
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      role="radio"
                      aria-checked={selectedVariantId === variant.id}
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setQuantity(1);
                        // Shareable link to this color, without reloading the page.
                        const url = new URL(window.location.href);
                        url.searchParams.set('variant', variant.id);
                        window.history.replaceState(window.history.state, '', url.toString());
                      }}
                      className={`border p-3 text-start transition ${selectedVariantId === variant.id ? 'border-store-navy bg-ivory-50' : 'border-store-divider hover:border-store-wood/40'} ${variant.stock > 0 ? '' : 'opacity-60'}`}
                    >
                      <p className="text-sm font-bold text-gray-950">{variantLabelOf(variant, language === 'ar')}</p>
                      {[variant.size, variant.capacity].some(Boolean) ? (
                        <p className="mt-1 text-xs text-gray-500">{[variant.size, variant.capacity].filter(Boolean).join(' / ')}</p>
                      ) : null}
                      <p className="mt-2 text-xs font-bold text-gray-700">
                        {formatPrice(variant.price ?? product.price, language)}
                        {(() => {
                          const was = validCompareAt(variant.price ?? product.price, variant.oldPrice);
                          if (!was) return null;
                          // Own line, so the struck price and badge never overflow a narrow color button.
                          return (
                            <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-store-muted line-through">{formatPrice(was, language)}</span>
                              <span className="rounded bg-homex-terracotta-ink px-1 py-px text-[10px] font-bold text-white">
                                {language === 'ar' ? `خصم ${discountPercentOf(variant.price ?? product.price, was)}%` : `-${discountPercentOf(variant.price ?? product.price, was)}%`}
                              </span>
                            </span>
                          );
                        })()}
                        <span className="block pt-1 text-[11px] font-semibold text-store-muted md:inline md:ms-2 md:text-xs">
                          {stockLabel(stockStateOf(variant.stock), language === 'ar')}
                        </span>
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {shortDescription?.trim() && (
              <p className="mt-5 text-sm leading-7 text-gray-600">{shortDescription}</p>
            )}

            {isDisplayInStock && !buttonsOff && (
              <div className="mt-5 flex items-center gap-4">
                <span className="text-sm font-bold text-gray-800">{language === 'ar' ? 'الكمية' : 'Quantity'}</span>
                <div className="flex items-center overflow-hidden rounded-md border border-gray-300">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="flex h-10 w-10 items-center justify-center hover:bg-gray-50" aria-label="Decrease quantity"><Minus size={15} /></button>
                  <span className="w-12 text-center text-sm font-bold">{quantity}</span>
                  <button onClick={() => setQuantity(Math.min(displayStock, quantity + 1))} className="flex h-10 w-10 items-center justify-center hover:bg-gray-50" aria-label="Increase quantity"><Plus size={15} /></button>
                </div>
              </div>
            )}

            <div className="mt-5 hidden gap-3 md:flex">
              {buttonsOff ? null : isDisplayInStock ? (
                <>
                  <Link
                    href="/checkout"
                    onClick={() => {
                      const cartProduct = buildCartProduct();
                      addItem(cartProduct, quantity, buildCartOptions());
                      trackAddToCart({
                        product_id: cartProduct.id,
                        sku: cartProduct.sku,
                        product_name: cartProduct.name,
                        category: cartProduct.category,
                        price: displayPrice,
                        quantity,
                        currency: 'EGP',
                        value: displayPrice * quantity,
                        content_ids: [cartProduct.id],
                        content_name: cartProduct.name,
                        content_type: 'product',
                      });
                    }}
                    className="btn-primary min-h-12 flex-1 text-base"
                  >
                    <Zap size={18} /> {language === 'ar' ? 'اطلب الآن' : 'Order Now'}
                  </Link>
                  <button onClick={handleAddToCart} className="btn-secondary min-h-12 flex-1 text-base">
                    <ShoppingCart size={18} /> {added ? (language === 'ar' ? 'تمت الإضافة' : 'Added') : t('addToCart')}
                  </button>
                </>
              ) : (
                <button disabled className="btn-outline min-h-12 flex-1">{stockLabel('sold_out', language === 'ar')}</button>
              )}
            </div>
            {isDisplayInStock && !buttonsOff && (
              <p className="mt-2 hidden text-center text-xs font-semibold text-gray-500 md:block">
                {language === 'ar'
                  ? 'لا يوجد دفع مسبق، والدفع نقدًا عند الاستلام فقط.'
                  : 'No upfront payment required. Cash on delivery only.'}
              </p>
            )}
          </div>
        </div>

        <div className="card mt-6">
          <div className="flex gap-1 border-b border-gray-200 px-4 pt-4">
            {shownTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`border-b-2 px-3 pb-3 text-sm font-bold ${effectiveTab === tab ? 'border-store-navy text-store-navy' : 'border-transparent text-gray-500'}`}
              >
                {tab === 'specs' ? (language === 'ar' ? 'المواصفات' : 'Specifications') : (language === 'ar' ? 'الوصف' : 'Description')}
              </button>
            ))}
          </div>
          <div className="p-5">
            {effectiveTab === 'description' ? (
              <div>
                <p className="leading-7 text-gray-600">{description}</p>
                {(product.keyFeatures?.length ?? 0) > 0 && (
                  <div className="mt-6 border-t border-gray-100 pt-5">
                    <p className="text-sm font-bold text-store-navy">
                      {language === 'ar' ? 'أبرز المزايا' : 'Key highlights'}
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-gray-800">
                      {(product.keyFeatures ?? []).map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-store-navy" aria-hidden />
                          <span>{pickLang(line, language)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                {Object.keys(product.specs).length === 0 ? (
                  <p className="text-sm font-medium text-gray-500">{language === 'ar' ? 'لا توجد مواصفات مسجلة.' : 'No specifications listed.'}</p>
                ) : (
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-gray-100">
                      {Object.entries(product.specs).map(([label, value]) => (
                        <tr key={label}>
                          <td className="w-44 py-3 font-bold text-gray-500">{pickLang(label, language)}</td>
                          <td className="py-3 text-gray-900">{pickLang(String(value), language)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>

        {(product.compatibility?.trim() || product.warrantyNote?.trim()) && (
          <div className="card mt-6 space-y-4 border border-store-divider p-5">
            {product.compatibility?.trim() && (
              <div>
                <h3 className="font-display text-sm font-semibold text-store-navy">{language === 'ar' ? 'التوافق' : 'Compatibility'}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{product.compatibility}</p>
              </div>
            )}
            {product.warrantyNote?.trim() && (
              <div className={`${product.compatibility?.trim() ? 'border-t border-store-divider pt-4' : ''}`}>
                <h3 className="font-display text-sm font-semibold text-store-navy">{language === 'ar' ? 'ملاحظات الضمان' : 'Warranty note'}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{product.warrantyNote}</p>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 grid gap-4 border border-store-divider bg-white md:grid-cols-2">
          <div className="border-b border-store-divider p-4 md:border-b-0 md:border-e md:pe-6">
            <SupportBeforeBuy variant="compact" />
          </div>
          <div className="p-4">
            <h3 className="font-display text-sm font-semibold text-store-navy">
              {language === 'ar' ? 'الدفع والاسترجاع' : 'Payment & returns'}
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-store-muted">
              <li>{ORDERING_ENABLED
                ? (language === 'ar' ? 'الدفع عند الاستلام.' : 'Cash on delivery.')
                : (language === 'ar' ? 'الطلبات غير متاحة حاليًا.' : 'Ordering is currently unavailable.')}</li>
              <li>{language === 'ar' ? 'راجع سياسة الاسترجاع والشروط قبل الطلب.' : 'Check the return policy and terms before ordering.'}</li>
            </ul>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold">
              <Link href="/return-policy" className="text-store-navy hover:underline">
                {language === 'ar' ? 'سياسة الاسترجاع' : 'Return policy'}
              </Link>
              <Link href="/terms" className="text-store-navy hover:underline">
                {language === 'ar' ? 'الشروط' : 'Terms'}
              </Link>
            </div>
          </div>
        </div>

        {(product.warrantyText || product.deliveryText) && (
          <div className="mt-6 border border-store-divider bg-ivory-50 p-4 text-sm text-store-ink">
            <p className="text-sm font-bold text-store-navy">
              {language === 'ar' ? 'تفاصيل من الكتالوج' : 'Catalogue notes'}
            </p>
            {product.warrantyText && (
              <p className="mt-2 text-xs leading-relaxed"><strong>{language === 'ar' ? 'الضمان:' : 'Warranty:'}</strong> {product.warrantyText}</p>
            )}
            {product.deliveryText && (
              <p className="mt-2 text-xs leading-relaxed"><strong>{language === 'ar' ? 'التوصيل:' : 'Delivery:'}</strong> {product.deliveryText}</p>
            )}
          </div>
        )}

        <section className="card mt-6 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-store-ink">{language === 'ar' ? 'تقييمات العملاء' : 'Customer Reviews'}</h2>
            <span className="border border-store-divider bg-ivory-50 px-2 py-0.5 text-xs font-bold text-store-muted">{reviews.length}</span>
          </div>
          {reviews.length === 0 ? (
            <div className="border border-dashed border-store-divider bg-ivory-50 p-6 text-center">
              <p className="font-bold text-gray-800">{language === 'ar' ? 'لا توجد تقييمات بعد' : 'No reviews yet'}</p>
              <p className="mt-1 text-sm text-gray-500">{language === 'ar' ? 'سيظهر هنا تقييم العملاء بعد المراجعة.' : 'Approved customer reviews will appear here.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => {
                const raw = review.rating;
                const num = raw != null && Number.isFinite(Number(raw)) ? Number(raw) : null;
                const hasRating = num != null && num > 0;
                const clamped = hasRating ? Math.min(5, Math.max(0, num!)) : null;
                return (
                  <article key={review.id} className="border border-store-divider bg-white p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                      <p className="font-bold text-gray-950">{review.customer_name || (language === 'ar' ? `عميل ${BRAND_NAME}` : `${BRAND_NAME} customer`)}</p>
                      {hasRating && clamped != null ? (
                        <div className="flex items-center gap-1.5">
                          <span className="flex items-center gap-0.5" aria-hidden>
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                size={14}
                                className={
                                  idx < Math.round(clamped)
                                    ? 'fill-amber-400/90 text-amber-500'
                                    : 'fill-gray-200 text-gray-200'
                                }
                              />
                            ))}
                          </span>
                          <span className="text-sm font-bold text-brand-700">{clamped.toFixed(1)}/5</span>
                        </div>
                      ) : (
                        <span className="text-sm font-semibold text-store-muted">
                          {language === 'ar' ? 'بدون تقييم' : 'No rating'}
                        </span>
                      )}
                    </div>
                    {review.comment && <p className="text-sm leading-6 text-gray-600">{review.comment}</p>}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {related.length > 0 && (
          <section className="mt-10">
            <h2 className="section-heading mb-5 text-store-ink">{language === 'ar' ? 'منتجات ذات صلة' : 'Related Products'}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {related.map((item) => <ProductCard key={item.id} product={item} />)}
            </div>
          </section>
        )}
        {bundlePicks.length > 0 && (
          <section className="mt-8">
            <h2 className="section-heading mb-5 text-store-ink">{pdpBundleHeading(product, language === 'ar')}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {bundlePicks.map((item) => <ProductCard key={item.id} product={item} />)}
            </div>
          </section>
        )}
      </div>

      {!buttonsOff && !isDisplayInStock && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white px-4 pb-4 pt-3 md:hidden">
          <button type="button" disabled className="btn-outline flex min-h-12 w-full justify-center text-sm font-extrabold">
            {stockLabel('sold_out', language === 'ar')}
          </button>
        </div>
      )}
      {!buttonsOff && isDisplayInStock && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white px-4 pb-4 pt-3 shadow-[0_-6px_20px_rgba(0,0,0,0.12)] md:hidden">
          {contactForPrice ? (
            <Link href="/contact" className="btn-primary flex min-h-12 w-full justify-center text-sm font-extrabold">
              <MessageCircle size={16} />
              {language === 'ar' ? 'تواصل لطلب السعر' : 'Contact to order'}
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <div className="min-w-0 rounded-xl border border-store-divider bg-ivory-50 px-3 py-2">
                <p className="text-xs font-semibold text-store-muted">{language === 'ar' ? 'السعر' : 'Price'}</p>
                <p className="font-display truncate text-base font-bold text-store-navy">{formatPrice(displayPrice, language)}</p>
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                className="btn-primary min-h-12 flex-1 justify-center text-sm font-extrabold"
              >
                <ShoppingCart size={16} />
                {added ? (language === 'ar' ? 'تمت الإضافة' : 'Added') : t('addToCart')}
              </button>
            </div>
          )}
          <p className="mt-1.5 text-center text-xs font-medium text-gray-500">
            {contactForPrice
              ? (language === 'ar' ? 'سنؤكد السعر معك قبل الطلب' : 'We confirm pricing with you before checkout')
              : (language === 'ar' ? 'الدفع عند الاستلام' : 'Cash on delivery')}
          </p>
        </div>
      )}
    </div>
  );
}
