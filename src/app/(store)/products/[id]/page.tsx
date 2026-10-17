'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import ProductCard from '@/components/ui/ProductCard';
import SafeImage from '@/components/ui/SafeImage';
import RetailIcon from '@/components/ui/RetailIcon';
import SupportBeforeBuy from '@/components/ui/SupportBeforeBuy';
import { supabase } from '@/lib/supabase';
import { normalizeProduct } from '@/lib/storefront';
import { Product, ProductVariant } from '@/types';
import { formatPrice } from '@/lib/format';
import { IM_ZONE_WARRANTY_6M } from '@/lib/brandCopy';
import { trackAddToCart, trackViewContent } from '@/lib/analytics';
import { HOMEPAGE_PRODUCT_SELECT } from '@/lib/homepageMerchandising';
import { PDP_PUBLIC_PRODUCT_SELECT, VARIANT_PUBLIC_SELECT } from '@/lib/publicCatalogSelect';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { derivePairWellFromPool } from '@/lib/bundleSuggestions';
import { publicBrandLabel } from '@/lib/brandDisplay';
import { isCoffeeBeansOrCapsulesProduct, isCoffeeMachineProduct } from '@/lib/catalog/bundlePairs';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';

interface Props {
  params: { id: string };
}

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
  return {
    id: asString(row, 'id'),
    productId: asString(row, 'product_id'),
    variantName: asString(row, 'variant_name') || 'Variant',
    color: asString(row, 'color') || undefined,
    size: asString(row, 'size') || undefined,
    capacity: asString(row, 'capacity') || undefined,
    price: 'price' in row && row.price !== null ? asNumber(row, 'price') : undefined,
    stock: asNumber(row, 'stock'),
    image: asString(row, 'image') || undefined,
    isActive: asBoolean(row, 'is_active'),
    createdAt: asString(row, 'created_at') || undefined,
  };
}

export default function ProductDetailPage({ params }: Props) {
  const { addItem } = useCart();
  const { language, t } = useLanguage();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedStrip, setRelatedStrip] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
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
          .eq('client_approved', true)
          .or('price.gt.0,price_egp.gt.0');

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
            .eq('is_approved', true)
            .order('created_at', { ascending: false }),
          supabase
            .from('product_variants')
            .select(VARIANT_PUBLIC_SELECT)
            .eq('product_id', resolvedProductId)
            .eq('is_active', true)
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
        setSelectedVariantId(nextVariants[0]?.id ?? '');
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
          .or('price.gt.0,price_egp.gt.0')
          .neq('id', resolvedProductId)
          .order('created_at', { ascending: false })
          .limit(96),
        supabase
          .from('products')
          .select(HOMEPAGE_PRODUCT_SELECT)
          .eq('is_active', true)
          .eq('client_approved', true)
          .or('price.gt.0,price_egp.gt.0')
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
          && item.price > 0
          && !!item.imageUrl,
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
  }, [params.id]);

  useEffect(() => {
    setGalleryIdx(0);
  }, [selectedVariantId, params.id, product?.id]);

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
      <div className="container-main py-20 text-center">
        <h2 className="mb-2 text-xl font-bold text-gray-800">{language === 'ar' ? 'المنتج غير موجود' : 'Product not found'}</h2>
        <Link href="/products" className="btn-primary mt-4">{t('products')}</Link>
      </div>
    );
  }

  const name = language === 'ar' && product.nameAr ? product.nameAr : product.name;
  const category = language === 'ar' && product.categoryAr ? product.categoryAr : product.category;
  const shortDescription = language === 'ar' && product.shortDescriptionAr ? product.shortDescriptionAr : product.shortDescription;
  const description = language === 'ar' && product.descriptionAr ? product.descriptionAr : product.description;
  const discountPercent = product.oldPrice ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100) : 0;
  const comparePrice = product.marketPrice ?? product.oldPrice;
  const displayPrice = selectedVariant?.price ?? product.price;
  const displayStock = selectedVariant ? selectedVariant.stock : product.stockCount;
  const contactForPrice =
    product.needsPrice === true
    || /^(contact|inquiry)$/i.test(String(product.priceStrategy ?? '').trim());
  const galleryPoolOrdered = Array.from(
    new Set(
      [product.imageUrl, ...(galleryImages ?? []), ...(product.images ?? [])].filter(
        (url): url is string => typeof url === 'string' && !!url.trim(),
      ),
    ),
  );
  const galleryForNav =
    !selectedVariant?.image && galleryPoolOrdered.length > 1 ? galleryPoolOrdered : null;
  const thumbCount = galleryForNav?.length ?? 0;
  const safeGalleryIdx = thumbCount ? ((galleryIdx % thumbCount) + thumbCount) % thumbCount : 0;
  const lineImage =
    selectedVariant?.image || (galleryForNav ? galleryForNav[safeGalleryIdx] : product.imageUrl ?? undefined);
  const isDisplayInStock = selectedVariant ? selectedVariant.stock > 0 : product.inStock;
  const savingsEGP = comparePrice ? comparePrice - displayPrice : 0;
  const shelfBrand = publicBrandLabel(product.brand);
  const shelfStockFew = isDisplayInStock && displayStock > 0 && displayStock <= 3;
  const shelfStockLabel =
    !isDisplayInStock
      ? (language === 'ar' ? 'غير متوفر' : 'Out of stock')
      : shelfStockFew
        ? (language === 'ar' ? 'كمية محدودة' : 'Few pieces left')
        : (language === 'ar' ? 'متوفر' : 'In stock');
  const hasDescription = Boolean(description?.trim());
  const shownTabs: Tab[] = hasDescription ? ['description', 'specs'] : ['specs'];
  const effectiveTab: Tab = activeTab === 'description' && !hasDescription ? 'specs' : activeTab;
  const reasonToBuy = (() => {
    const source = `${product.category} ${product.name}`.toLowerCase();
    if (source.includes('coffee') || source.includes('espresso')) {
      return language === 'ar'
        ? ['مثالي لتحضير القهوة اليومية في المنزل', 'حجم عملي يناسب المطابخ الصغيرة', 'استخدام وصيانة بسهولة']
        : ['Ideal for daily home coffee', 'Compact fit for smaller kitchens', 'Easy to use and maintain'];
    }
    if (source.includes('spare') || source.includes('part')) {
      return language === 'ar'
        ? ['يساعد في الحفاظ على أداء الجهاز', 'اختيار عملي للصيانة الدورية', 'يدعم الاستخدام اليومي بثقة']
        : ['Helps keep appliance performance steady', 'Practical choice for routine maintenance', 'Supports reliable everyday use'];
    }
    if (source.includes('kitchen') || source.includes('appliance') || source.includes('air fryer')) {
      return language === 'ar'
        ? ['مناسب للاستخدام اليومي في المطبخ', 'تصميم عملي يوفر المساحة', 'يساعدك على إنجاز أسرع للمهام اليومية']
        : ['Built for daily kitchen routines', 'Practical footprint that saves space', 'Supports faster everyday prep'];
    }
    return language === 'ar'
      ? ['اختيار موثوق للاستخدام اليومي', 'تصميم عملي يناسب البيت المصري', 'تشغيل وصيانة بسهولة']
      : ['Reliable for everyday use', 'Practical fit for Egyptian homes', 'Easy to operate and maintain'];
  })();
  const canonicalUrl = `https://imzoneonline.com/products/${product.id}`;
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
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://imzoneonline.com/' },
      { '@type': 'ListItem', position: 2, name: 'Products', item: 'https://imzoneonline.com/products' },
      {
        '@type': 'ListItem',
        position: 3,
        name: product.category || 'Category',
        item: `https://imzoneonline.com/products?category=${encodeURIComponent(product.categorySlug)}`,
      },
      { '@type': 'ListItem', position: 4, name: product.name, item: canonicalUrl },
    ],
  };

  function handleAddToCart() {
    if (!product || contactForPrice) return;
    const cartProduct = buildCartProduct();
    addItem(cartProduct, quantity, buildCartOptions());
    trackAddToCart({
      product_id: cartProduct.id,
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

  function getVariantLabel() {
    if (!selectedVariant) return '';
    return selectedVariant.variantName || [selectedVariant.color, selectedVariant.size, selectedVariant.capacity].filter(Boolean).join(' / ');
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
    const suffix = getVariantLabel();
    return {
      ...product!,
      id: product!.id,
      name: suffix ? `${product!.name} - ${suffix}` : product!.name,
      name_en: suffix ? `${product!.name_en} - ${suffix}` : product!.name_en,
      nameAr: suffix ? `${product!.nameAr ?? product!.name} - ${suffix}` : product!.nameAr,
      name_ar: suffix ? `${product!.name_ar} - ${suffix}` : product!.name_ar,
      price: displayPrice,
      priceEGP: displayPrice,
      stockCount: displayStock,
      inStock: isDisplayInStock,
      imageUrl: lineImage,
    };
  }

  return (
    <div className="animate-soft-fade bg-store-ivory py-4 pb-28 md:py-6 md:pb-10">
      <script type="application/ld+json" suppressHydrationWarning>
        {JSON.stringify(productJsonLd)}
      </script>
      <script type="application/ld+json" suppressHydrationWarning>
        {JSON.stringify(breadcrumbJsonLd)}
      </script>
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

        <div className="grid gap-4 border border-store-divider bg-white p-3.5 md:grid-cols-[1fr_1fr] md:gap-6 md:p-6 lg:gap-10">
          <div className="md:sticky md:top-32 md:self-start">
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
                  <SafeImage
                    src={lineImage}
                    alt={name}
                    className="max-h-[min(56vw,380px)] w-full max-w-full object-contain transition-transform duration-300 ease-in-out group-hover:scale-[1.2] md:max-h-[460px]"
                    loading="eager"
                  />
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
                  <span className="absolute start-3 top-3 bg-store-navy px-2.5 py-1 text-xs font-bold text-white">
                    -{discountPercent}%
                  </span>
                )}
                {product.isCheapest && (
                  <span className="absolute end-3 top-3 border border-store-wood/40 bg-white/95 px-2.5 py-1 text-xs font-bold text-store-wood shadow-sm">
                    {language === 'ar' ? 'أقل سعر' : 'Lowest price'}
                  </span>
                )}
                {!isDisplayInStock && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                    <span className="bg-brand-800 px-4 py-2 text-sm font-bold text-white">{t('outOfStock')}</span>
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
                        className={`relative h-14 w-14 shrink-0 overflow-hidden border-2 bg-white transition-colors ${
                          i === safeGalleryIdx ? 'border-store-navy' : 'border-store-divider hover:border-store-wood/50'
                        }`}
                        aria-label={language === 'ar' ? `صورة ${i + 1}` : `Image ${i + 1}`}
                      >
                        <SafeImage src={url} alt="" className="h-full w-full object-contain p-1" loading="lazy" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-store-wood">{category}</p>
            {shelfBrand ? (
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-store-muted">{shelfBrand}</p>
            ) : null}
            <h1 className="font-display text-2xl font-semibold leading-tight text-store-ink md:text-3xl">{name}</h1>
            {product.sku && (
              <p className="mt-1 font-mono text-xs text-store-muted">
                SKU: <span dir="ltr">{product.sku}</span>
              </p>
            )}

            <div className="my-5 rounded-xl border border-store-divider bg-ivory-50 p-4">
              <div className="flex flex-wrap items-baseline gap-3">
                {contactForPrice ? (
                  <span className="text-2xl font-extrabold tracking-tight text-store-navy">
                    {language === 'ar' ? 'تواصل للاستعلام عن السعر' : 'Contact for price'}
                  </span>
                ) : (
                  <>
                    <span className="text-3xl font-extrabold tracking-tight text-store-navy">{formatPrice(displayPrice, language)}</span>
                    {comparePrice && comparePrice > displayPrice && (
                      <span className="text-base font-medium text-store-muted line-through">{formatPrice(comparePrice, language)}</span>
                    )}
                    {discountPercent > 0 && (
                      <span className="rounded bg-store-navy px-2 py-0.5 text-xs font-bold text-white">-{discountPercent}%</span>
                    )}
                  </>
                )}
              </div>
              {!contactForPrice && savingsEGP > 0 && (
                <p className="mt-1 text-sm font-semibold text-store-wood">
                  {language === 'ar' ? `وفر ${formatPrice(savingsEGP, language)}` : `Save ${formatPrice(savingsEGP, language)}`}
                </p>
              )}
              {contactForPrice && (
                <p className="mt-2 text-sm text-store-ink">
                  {language === 'ar'
                    ? 'سيتم تأكيد السعر معك قبل إتمام الطلب.'
                    : 'We will confirm pricing with you before completing an order.'}
                </p>
              )}
              <p
                className={`mt-3 text-sm font-semibold ${
                  !isDisplayInStock ? 'text-store-muted' : shelfStockFew ? 'text-store-wood' : 'text-emerald-800'
                }`}
              >
                {shelfStockLabel}
              </p>
              <div className="mt-4 space-y-2 border-t border-store-divider/80 pt-3 text-xs font-medium text-store-ink md:text-sm">
                <p className="flex items-center gap-2">
                  <Banknote size={14} className="shrink-0 text-store-wood" />
                  {language === 'ar' ? 'الدفع عند الاستلام متاح' : 'Cash on delivery available'}
                </p>
                <p className="flex items-center gap-2">
                  <Truck size={14} className="shrink-0 text-store-wood" />
                  {language === 'ar' ? 'التوصيل داخل مصر' : 'Delivery across Egypt'}
                </p>
                <p className="flex items-start gap-2">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-store-wood" />
                  {language === 'ar' ? 'ضمان على المنتجات المؤهّلة وفق سياسة العلامة' : 'Warranty on eligible products per brand policy'}
                </p>
                <Link href="/contact" className="flex items-center gap-2 text-store-navy underline-offset-4 hover:text-store-wood hover:underline">
                  <MessageCircle size={14} className="shrink-0 text-store-wood" />
                  {language === 'ar' ? 'دعم قبل الشراء' : 'Support before buying'}
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-store-divider bg-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-store-wood">
                {language === 'ar' ? 'لماذا تشتري هذا المنتج' : 'Why buy this'}
              </p>
              <ul className="mt-2 space-y-1.5 text-sm text-store-ink">
                {reasonToBuy.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-[0.38rem] h-1.5 w-1.5 shrink-0 rounded-full bg-store-navy" aria-hidden />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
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

            {variants.length > 0 && (
              <div className="mt-5 border border-store-divider bg-white p-4">
                <p className="mb-3 text-sm font-bold text-gray-900">{language === 'ar' ? 'اختر الخيار' : 'Choose variant'}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setQuantity(1);
                      }}
                      className={`border p-3 text-start transition ${selectedVariantId === variant.id ? 'border-store-navy bg-ivory-50' : 'border-store-divider hover:border-store-wood/40'}`}
                    >
                      <p className="text-sm font-bold text-gray-950">{variant.variantName}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        {[variant.color, variant.size, variant.capacity].filter(Boolean).join(' / ') || (language === 'ar' ? 'خيار متاح' : 'Available option')}
                      </p>
                      <p className="mt-2 text-xs font-bold text-gray-700">
                        {formatPrice(variant.price ?? product.price, language)}
                        <span className="block pt-1 text-[11px] font-semibold text-store-muted md:inline md:ms-2 md:text-xs">
                          {variant.stock <= 0
                            ? (language === 'ar' ? 'غير متوفر' : 'Out of stock')
                            : variant.stock <= 3
                              ? (language === 'ar' ? 'كمية محدودة' : 'Few pieces left')
                              : (language === 'ar' ? 'متوفر' : 'In stock')}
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

            {isDisplayInStock && !contactForPrice && (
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
              {contactForPrice ? (
                <Link href="/contact" className="btn-primary min-h-12 flex-1 text-base justify-center">
                  <MessageCircle size={18} /> {language === 'ar' ? 'تواصل لطلب السعر' : 'Contact to order'}
                </Link>
              ) : isDisplayInStock ? (
                <>
                  <Link
                    href="/checkout"
                    onClick={() => {
                      const cartProduct = buildCartProduct();
                      addItem(cartProduct, quantity, buildCartOptions());
                      trackAddToCart({
                        product_id: cartProduct.id,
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
                <button disabled className="btn-outline min-h-12 flex-1">{t('outOfStock')}</button>
              )}
            </div>
            {isDisplayInStock && (
              <p className="mt-2 hidden text-center text-xs font-semibold text-gray-400 md:block">
                {language === 'ar'
                  ? 'لا دفع مسبق؛ الدفع عند الاستلام فقط.'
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
                    <p className="text-[11px] font-black uppercase tracking-wide text-store-wood">
                      {language === 'ar' ? 'أبرز المزايا' : 'Key highlights'}
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-gray-800">
                      {(product.keyFeatures ?? []).map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-store-navy" aria-hidden />
                          <span>{line}</span>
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
                          <td className="w-44 whitespace-nowrap py-3 font-bold text-gray-500">{label}</td>
                          <td className="py-3 text-gray-900">{value}</td>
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
              {language === 'ar' ? 'التوصيل والاسترجاع' : 'Delivery & returns'}
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-store-muted">
              <li>{language === 'ar' ? 'الدفع عند الاستلام' : 'Cash on Delivery available.'}</li>
              <li>{language === 'ar' ? 'توصيل داخل مصر' : 'Delivery across Egypt.'}</li>
              <li>{language === 'ar' ? 'منتجات بضمان حسب السياسة' : 'Warranty-backed products per brand policy.'}</li>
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
            <p className="text-xs font-bold uppercase tracking-wide text-store-wood">
              {language === 'ar' ? 'تفاصيل من الكتالوج' : 'Catalog notes'}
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
                      <p className="font-bold text-gray-950">{review.customer_name || (language === 'ar' ? 'عميل IM ZONE' : 'IM ZONE customer')}</p>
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

      {(contactForPrice || isDisplayInStock) && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white px-4 pb-4 pt-3 shadow-[0_-6px_20px_rgba(0,0,0,0.12)] md:hidden">
          {contactForPrice ? (
            <Link href="/contact" className="btn-primary flex min-h-12 w-full justify-center text-sm font-extrabold">
              <MessageCircle size={16} />
              {language === 'ar' ? 'تواصل لطلب السعر' : 'Contact to order'}
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <div className="min-w-0 rounded-xl border border-store-divider bg-ivory-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-store-muted">{language === 'ar' ? 'السعر' : 'Price'}</p>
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
          <p className="mt-1.5 text-center text-[11px] font-semibold text-gray-400">
            {contactForPrice
              ? (language === 'ar' ? 'سنؤكد السعر معك قبل الطلب' : 'We confirm pricing with you before checkout')
              : (language === 'ar' ? 'الدفع عند الاستلام + توصيل داخل مصر' : 'Cash on delivery + delivery across Egypt')}
          </p>
        </div>
      )}
    </div>
  );
}
