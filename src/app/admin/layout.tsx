import { LanguageProvider } from '@/context/LanguageContext';
import AdminSessionGuard from '@/components/admin/AdminSessionGuard';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <AdminSessionGuard />
      <div className="min-h-screen bg-slate-100 text-gray-950">{children}</div>
    </LanguageProvider>
  );
}
