type AnalyticsItem = {
  id?: string;
  name?: string;
  category?: string;
  price?: number;
  quantity?: number;
};

type AnalyticsPayload = {
  product_id?: string;
  product_name?: string;
  category?: string;
  price?: number;
  quantity?: number;
  currency?: 'EGP';
  value?: number;
  content_ids?: string[];
  content_name?: string;
  content_type?: string;
  items?: AnalyticsItem[];
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
const gaMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();

function isBrowser() {
  return typeof window !== 'undefined';
}

function shouldTrack() {
  return isBrowser() && process.env.NODE_ENV === 'production';
}

function hasGa() {
  return shouldTrack() && Boolean(gaMeasurementId) && typeof window.gtag === 'function';
}

function hasMeta() {
  return shouldTrack() && Boolean(pixelId) && typeof window.fbq === 'function';
}

function toGaItems(payload?: AnalyticsPayload) {
  if (!payload) return undefined;
  const baseItem = payload.product_id || payload.product_name
    ? {
        item_id: payload.product_id,
        item_name: payload.product_name,
        item_category: payload.category,
        price: payload.price,
        quantity: payload.quantity,
      }
    : undefined;

  const explicitItems = payload.items?.map((item) => ({
    item_id: item.id,
    item_name: item.name,
    item_category: item.category,
    price: item.price,
    quantity: item.quantity,
  }));

  if (explicitItems && explicitItems.length > 0) return explicitItems;
  if (baseItem) return [baseItem];
  return undefined;
}

function toMetaPayload(payload?: AnalyticsPayload) {
  if (!payload) return undefined;
  const out: Record<string, unknown> = {};
  if (payload.content_ids?.length) out.content_ids = payload.content_ids;
  if (payload.content_name) out.content_name = payload.content_name;
  if (payload.content_type) out.content_type = payload.content_type;
  if (payload.value != null) out.value = payload.value;
  if (payload.currency) out.currency = payload.currency;
  if (payload.product_name && !out.content_name) out.content_name = payload.product_name;
  if (payload.product_id && !out.content_ids) out.content_ids = [payload.product_id];
  return out;
}

export function getTrackingIds() {
  return { pixelId, gaMeasurementId };
}

/** `meta: false` skips the Pixel: its init snippet already sends the landing page's PageView. */
export function trackPageView(path: string, opts: { meta?: boolean } = {}) {
  if (hasGa()) {
    window.gtag?.('event', 'page_view', {
      page_path: path,
    });
  }
  if (opts.meta !== false && hasMeta()) {
    window.fbq?.('track', 'PageView');
  }
}

export function trackViewContent(payload: AnalyticsPayload) {
  if (hasGa()) {
    window.gtag?.('event', 'view_item', {
      currency: payload.currency ?? 'EGP',
      value: payload.value ?? payload.price ?? 0,
      items: toGaItems(payload),
    });
  }
  if (hasMeta()) {
    window.fbq?.('track', 'ViewContent', toMetaPayload(payload));
  }
}

export function trackAddToCart(payload: AnalyticsPayload) {
  if (hasGa()) {
    window.gtag?.('event', 'add_to_cart', {
      currency: payload.currency ?? 'EGP',
      value: payload.value ?? payload.price ?? 0,
      items: toGaItems(payload),
    });
  }
  if (hasMeta()) {
    window.fbq?.('track', 'AddToCart', toMetaPayload(payload));
  }
}

export function trackInitiateCheckout(payload: AnalyticsPayload) {
  if (hasGa()) {
    window.gtag?.('event', 'begin_checkout', {
      currency: payload.currency ?? 'EGP',
      value: payload.value ?? 0,
      items: toGaItems(payload),
    });
  }
  if (hasMeta()) {
    window.fbq?.('track', 'InitiateCheckout', toMetaPayload(payload));
  }
}

export function trackPurchase(payload: AnalyticsPayload & { transaction_id?: string }) {
  if (hasGa()) {
    window.gtag?.('event', 'purchase', {
      transaction_id: payload.transaction_id,
      currency: payload.currency ?? 'EGP',
      value: payload.value ?? 0,
      items: toGaItems(payload),
    });
  }
  if (hasMeta()) {
    window.fbq?.('track', 'Purchase', toMetaPayload(payload));
    window.fbq?.('track', 'Lead', toMetaPayload(payload));
  }
}
