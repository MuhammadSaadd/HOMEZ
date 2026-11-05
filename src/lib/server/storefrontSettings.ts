import 'server-only';

import { unstable_cache } from 'next/cache';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { STOREFRONT_HOMEPAGE_TAG } from '@/lib/server/storefrontCacheInvalidation';
import { DEFAULT_HOMEPAGE_SETTINGS, SETTINGS_KEY, normalizeHomepageSettings, type HomepageSettings } from '@/lib/storefrontSettings';
import { CATALOG_REVALIDATE_SECONDS } from '@/lib/server/catalogIndex';

/** store_settings has no anon policy, so the public-safe homepage key is read on the server only. */
async function readHomepageSettings(): Promise<HomepageSettings> {
  const { data, error } = await getAdminServiceSupabase().from('store_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
  if (error) throw new Error(`homepage settings unavailable: ${error.message}`);
  return normalizeHomepageSettings(data?.value ?? null);
}

const cached = unstable_cache(readHomepageSettings, ['storefront-homepage-settings-v1'], {
  revalidate: CATALOG_REVALIDATE_SECONDS,
  tags: [STOREFRONT_HOMEPAGE_TAG],
});

/** Homepage settings for rendering; defaults when unreadable so the storefront never breaks. */
export async function getHomepageSettingsServer(): Promise<HomepageSettings> {
  try {
    return await cached();
  } catch (e) {
    console.error('[storefrontSettings] read failed:', e instanceof Error ? e.message : e);
    return DEFAULT_HOMEPAGE_SETTINGS;
  }
}
