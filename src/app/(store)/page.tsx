import { isNovemberCampaignLive } from '@/lib/campaign';
import type { Metadata } from 'next';
import HomePageClient from '@/app/(store)/HomePageClient';
import { getCatalogIndexRows, getHomepageBannersServer } from '@/lib/server/catalogIndex';
import { getHomepageSettingsServer } from '@/lib/server/storefrontSettings';
import { getPublicMarketReferences } from '@/lib/server/marketComparisons';
import { BRAND_NAME, BRAND_SOCIAL_IMAGE, BRAND_TAGLINE, SITE_URL as SITE } from '@/lib/brand';
import { ORDERING_ENABLED } from '@/lib/sitePublic';

const TITLE = `${BRAND_NAME} | ${BRAND_TAGLINE.en}`;
const DESCRIPTION = ORDERING_ENABLED
  ? 'Shop home appliances, espresso and capsule machines, and kitchen essentials in Egypt with EGP prices and cash on delivery.'
  : 'Explore home appliances, espresso and capsule machines, and kitchen essentials in Egypt with bilingual details and EGP prices where available.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [BRAND_NAME, 'home appliances Egypt', 'coffee machines Egypt', 'kitchen appliances', 'cash on delivery', 'EGP'],
  alternates: {
    canonical: SITE,
    languages: {
      'en-EG': SITE,
      'ar-EG': SITE,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    alternateLocale: ['ar_EG'],
    url: SITE,
    siteName: BRAND_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [BRAND_SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [BRAND_SOCIAL_IMAGE.url],
  },
};

/** Static page, refreshed at most every 5 minutes; owner edits revalidate it immediately through cache tags. */
export const revalidate = 300;

export default async function HomePage() {
  const [initialItems, banners, settings, marketRefs] = await Promise.all([
    getCatalogIndexRows(), getHomepageBannersServer(), getHomepageSettingsServer(), getPublicMarketReferences(),
  ]);
  return <HomePageClient initialItems={initialItems} banners={banners} settings={settings} marketRefs={marketRefs} campaignLive={isNovemberCampaignLive()} />;
}
