import { redirect } from 'next/navigation';
import { getAdminAppBasePath } from '@/lib/adminBasePath';

export default function AdminPage() {
  redirect(`${getAdminAppBasePath()}/login`);
}
