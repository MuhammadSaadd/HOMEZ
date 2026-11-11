import type { Metadata, Viewport } from 'next';
import { LanguageProvider } from '@/context/LanguageContext';
import AdminSessionGuard from '@/components/admin/AdminSessionGuard';
import AdminManifestLink from '@/components/admin/AdminManifestLink';

/** Installable Admin: AdminManifestLink points the manifest at <secret prefix>/manifest.webmanifest in the browser. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  applicationName: 'homeX Admin',
  appleWebApp: { capable: true, title: 'homeX Admin', statusBarStyle: 'black-translucent' },
  icons: { apple: [{ url: '/brand/admin-apple-touch-icon.png', sizes: '180x180' }] },
};

export const viewport: Viewport = { themeColor: '#182B2D' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <AdminSessionGuard />
      <AdminManifestLink />
      <div className="min-h-screen bg-slate-100 text-gray-950">{children}</div>
    </LanguageProvider>
  );
}
