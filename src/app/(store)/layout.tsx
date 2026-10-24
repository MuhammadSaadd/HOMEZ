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

/** Static pages under this layout refresh at most once a minute (the catalogue read is cached for the same period). */
export const revalidate = 60;

async function readInitialAvailability(): Promise<DepartmentAvailability> {
  const rows = await getCatalogIndexRows();
  if (!rows) return { status: 'unavailable' };
  return { status: 'ready', bySlug: summarizeDepartments(rows.map((row) => sanitizeProductForPublic(normalizeProduct(row)))) };
}

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const initialAvailability = await readInitialAvailability();
  return (
    <LanguageProvider>
      <CartProvider>
        <DepartmentAvailabilityProvider initial={initialAvailability}>
          <a href="#main-content" className="skip-link">Skip to content</a>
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
