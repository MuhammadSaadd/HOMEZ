import type { Metadata } from 'next';
import {
  absoluteImage,
  buildProductDescription,
  buildProductTitle,
  fetchProductMetaForSeo,
} from '@/lib/seo/fetchProductMeta';

const SITE = 'https://imzoneonline.com';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const row = await fetchProductMetaForSeo(params.id);
  if (!row) {
    return {
      title: { absolute: `Product | Buy Online in Egypt | IM ZONE` },
      alternates: { canonical: `${SITE}/products/${params.id}` },
    };
  }
  const title = buildProductTitle(row);
  const description = buildProductDescription(row);
  const image = absoluteImage(row.image_url || row.image);
  const url = `${SITE}/products/${params.id}`;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: { 'en-EG': url, 'ar-EG': url } },
    openGraph: {
      type: 'website',
      locale: 'en_EG',
      alternateLocale: ['ar_EG'],
      url,
      siteName: 'IM ZONE',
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

export default function ProductIdLayout({ children }: { children: React.ReactNode }) {
  return children;
}
