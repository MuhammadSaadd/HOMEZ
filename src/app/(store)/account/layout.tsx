import type { Metadata } from 'next';

// Private/transactional page: keep it out of search results (links still followed).
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function NoIndexLayout({ children }: { children: React.ReactNode }) {
  return children;
}
