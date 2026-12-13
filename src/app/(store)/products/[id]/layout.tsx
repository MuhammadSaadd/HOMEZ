import type { Metadata } from 'next';
import {
  absoluteImage,
  buildProductDescription,
  buildProductJsonLd,
  buildProductTitle,
  fetchProductMetaForSeo,
} from '@/lib/seo/fetchProductMeta';

import { redirect } from 'next/navigation';
import { BRAND_NAME, SITE_URL as SITE } from '@/lib/brand';
import { mergedProductRedirectPath } from '@/lib/server/mergedProductRedirect';

/**
 * No product pages are prebuilt; each is rendered on first visit and then served from the ISR cache
 * (revalidate 300 from the store layout) instead of running a function on every view. Product data,
 * prices and stock on the page are fetched live in the browser, and checkout re-prices on the server.
 */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params: paramsPromise }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const params = await paramsPromise;
  const row = await fetchProductMetaForSeo(params.id);
  if (!row) {
    return {
      title: { absolute: `Product | ${BRAND_NAME}` },
      alternates: { canonical: `${SITE}/products/${params.id}` },
      // Unknown or unpublished product (e.g. on supplier-verification hold): keep it out of search results.
      robots: { index: false, follow: true },
    };
  }
  const title = buildProductTitle(row);
  const description = buildProductDescription(row);
  const image = absoluteImage(row.image_url || row.image);
  const url = `${SITE}/products/${params.id}`;
  const hasPhoto = Boolean(row.image_url || row.image);

  return {
    title: { absolute: title },
    // Same policy as before: listings without their own photo stay out of search results until one is added.
    ...(hasPhoto ? {} : { robots: { index: false, follow: true } }),
    description,
    alternates: { canonical: url, languages: { 'en-EG': url, 'ar-EG': url } },
    openGraph: {
      type: 'website',
      locale: 'en_EG',
      alternateLocale: ['ar_EG'],
      url,
      siteName: BRAND_NAME,
      title,
      description,
      images: [{ url: image, width: 1200, height: 1200, alt: String(row.name_en ?? row.name ?? 'Product') }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function ProductIdLayout({ children, params: paramsPromise }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const row = await fetchProductMetaForSeo(params.id);
  if (!row) {
    // A per-color product merged into another product: send old links and search results to its color.
    // Temporary (307), not permanent: browsers keep a permanent redirect indefinitely, so after an undo
    // (unmerge_product_variants) visitors would still be sent away from the restored product. Switch to
    // permanentRedirect once merges are final.
    const target = await mergedProductRedirectPath(params.id);
    if (target) redirect(target);
  }
  const jsonLd = row && (row.image_url || row.image) ? buildProductJsonLd(row, `${SITE}/products/${params.id}`) : null;
  return (
    <>
      {jsonLd ? (
        // JSON is escaped for </script> safety; values come from our own catalogue.
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      ) : null}
      {children}
    </>
  );
}
