import { CartProvider } from '@/context/CartContext';
import { LanguageProvider } from '@/context/LanguageContext';
import AnalyticsProvider from '@/components/analytics/AnalyticsProvider';
import Header from '@/components/layout/Header';
import FloatingSupport from '@/components/ui/FloatingSupport';
import Footer from '@/components/layout/Footer';
import { DepartmentAvailabilityProvider } from '@/lib/departmentAvailability';
import { summarizeDepartments, type DepartmentAvailability } from '@/lib/departmentSummary';
import { getCatalogIndexRows } from '@/lib/server/catalogIndex';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import AnnouncementTicker from '@/components/layout/AnnouncementTicker';
import IntroSplash from '@/components/layout/IntroSplash';
import { getHomepageSettingsServer } from '@/lib/server/storefrontSettings';

/** Static pages under this layout refresh at most every 5 minutes; admin edits invalidate the cached reads immediately. */
export const revalidate = 300;

async function readInitialAvailability(): Promise<DepartmentAvailability> {
  const rows = await getCatalogIndexRows();
  if (!rows) return { status: 'unavailable' };
  return { status: 'ready', bySlug: summarizeDepartments(rows.map((row) => sanitizeProductForPublic(normalizeProduct(row)))) };
}

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [initialAvailability, settings] = await Promise.all([readInitialAvailability(), getHomepageSettingsServer()]);
  return (
    <LanguageProvider>
      <CartProvider>
        <DepartmentAvailabilityProvider initial={initialAvailability}>
          <IntroSplash enabled={settings.intro_enabled} />
          {/* Records the entry URL (with any ad click IDs / UTMs) before hydration; read by src/lib/attribution.ts. */}
          <script dangerouslySetInnerHTML={{ __html: 'window.__hxLanding=window.__hxLanding||location.href;' }} />
          <a href="#main-content" className="skip-link">Skip to content</a>
          <AnnouncementTicker settings={settings.announcement} />
          <AnalyticsProvider />
          <Header />
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 overflow-x-clip focus:outline-none">{children}</main>
          <Footer />
          <FloatingSupport />
        </DepartmentAvailabilityProvider>
      </CartProvider>
    </LanguageProvider>
  );
}
