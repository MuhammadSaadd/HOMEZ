import type { Metadata } from 'next';

const SITE = 'https://imzoneonline.com';

export const metadata: Metadata = {
  title: { absolute: 'Shop All Products | Buy Online in Egypt | IM ZONE' },
  description:
    'Browse kitchen appliances, air fryers, coffee machines, small appliances & more in Egypt. Fast delivery & cash on delivery (COD) — IM ZONE.',
  alternates: { canonical: `${SITE}/products` },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    url: `${SITE}/products`,
    title: 'Shop Products | Buy Online in Egypt | IM ZONE',
    description:
      'Browse appliances & coffee essentials with COD and nationwide delivery.',
  },
};

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
