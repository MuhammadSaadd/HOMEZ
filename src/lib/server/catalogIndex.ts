import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';
import {
  fetchAllStorefrontSlimCatalogRows,
  STOREFRONT_DB_HAS_IMAGE_OR_EXTENDED,
  STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY,
} from '@/lib/server/storefrontPublicVisibility';
import { PUBLIC_CATEGORY_SELECT, PUBLIC_HOMEPAGE_SECTION_SELECT } from '@/lib/publicCatalogSelect';
import { MAX_ACTIVE_BANNERS, PUBLIC_BANNER_SELECT, type PublicBanner } from '@/lib/banners';
import {
  STOREFRONT_CATALOG_TAG,
  STOREFRONT_CATEGORIES_TAG,
  STOREFRONT_HOMEPAGE_TAG,
} from '@/lib/server/storefrontCacheInvalidation';

/**
 * Server-side, cached read of the public catalogue.
 *
 * One database read serves every page, API route and search request for up to `REVALIDATE_SECONDS`
 * (Next data cache), instead of one query per visitor. Only public, approved, priced products with an
 * image are returned (see `rowIsStorefrontPublicVisible`); this module uses the anon key only.
 *
 * Failures throw so that the data cache never stores an outage as if it were an empty catalogue.
 * Prices on listing cards can therefore be up to a minute old; checkout always recomputes totals from
 * the database, and product pages refresh price and stock on the client after load.
 */
export const CATALOG_REVALIDATE_SECONDS = 300;

type Row = Record<string, unknown>;

function anonClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !key) throw new Error('supabase env missing');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function readCatalogIndex(): Promise<Row[]> {
  const client = anonClient();
  let { rows, error } = await fetchAllStorefrontSlimCatalogRows(client, STOREFRONT_DB_HAS_IMAGE_OR_EXTENDED);
  if (error) {
    console.warn('[catalogIndex] extended image filter failed; retrying primary:', error);
    const retry = await fetchAllStorefrontSlimCatalogRows(client, STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY);
    rows = retry.rows;
    error = retry.error;
  }
  if (error) throw new Error(`catalog index unavailable: ${error}`);
  return rows;
}

async function readActiveCategories(): Promise<Row[]> {
  const { data, error } = await anonClient()
    .from('categories')
    .select(PUBLIC_CATEGORY_SELECT)
    .eq('is_active', true)
    .order('slug', { ascending: true });
  if (error) throw new Error(`categories unavailable: ${error.message}`);
  return (data ?? []) as unknown as Row[];
}

async function readHomepageSections(): Promise<Row[]> {
  const { data, error } = await anonClient()
    .from('homepage_sections')
    .select(PUBLIC_HOMEPAGE_SECTION_SELECT)
    .order('sort_order', { ascending: true })
    .limit(50);
  if (error) throw new Error(`homepage sections unavailable: ${error.message}`);
  return (data ?? []) as unknown as Row[];
}

const cachedHomepageSections = unstable_cache(readHomepageSections, ['storefront-homepage-sections-v1'], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: [STOREFRONT_HOMEPAGE_TAG],
});

async function readHomepageBanners(): Promise<PublicBanner[]> {
  const { data, error } = await anonClient()
    .from('homepage_banners')
    .select(PUBLIC_BANNER_SELECT)
    .order('sort_order', { ascending: true })
    .limit(MAX_ACTIVE_BANNERS);
  if (error) throw new Error(`homepage banners unavailable: ${error.message}`);
  return (data ?? []) as unknown as PublicBanner[];
}

const cachedHomepageBanners = unstable_cache(readHomepageBanners, ['storefront-homepage-banners-v1'], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: [STOREFRONT_HOMEPAGE_TAG],
});

/** Live promotional banners (RLS returns only enabled slides inside their schedule). Empty on failure. */
export async function getHomepageBannersServer(): Promise<PublicBanner[]> {
  try {
    return await cachedHomepageBanners();
  } catch (e) {
    console.error('[catalogIndex] homepage banners read failed:', e instanceof Error ? e.message : e);
    return [];
  }
}

const cachedIndex = unstable_cache(readCatalogIndex, ['storefront-catalog-index-v2'], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: [STOREFRONT_CATALOG_TAG],
});

const cachedCategories = unstable_cache(readActiveCategories, ['storefront-active-categories-v1'], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: [STOREFRONT_CATEGORIES_TAG],
});

/** Cached catalogue rows, or `null` when the database cannot be read (callers must show an unavailable state). */
export async function getCatalogIndexRows(): Promise<Row[] | null> {
  try {
    return await cachedIndex();
  } catch (e) {
    console.error('[catalogIndex] read failed:', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Public homepage CMS rows (promo, installment bar, custom banners). Null when unreadable: the page then shows no banners. */
export async function getHomepageSectionRowsServer(): Promise<Row[] | null> {
  try {
    return await cachedHomepageSections();
  } catch (e) {
    console.error('[catalogIndex] homepage sections read failed:', e instanceof Error ? e.message : e);
    return null;
  }
}

export async function getActiveCategoryRowsServer(): Promise<Row[] | null> {
  try {
    return await cachedCategories();
  } catch (e) {
    console.error('[catalogIndex] categories read failed:', e instanceof Error ? e.message : e);
    return null;
  }
}
