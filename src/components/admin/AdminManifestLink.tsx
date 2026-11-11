'use client';

import { useEffect } from 'react';
import { getPublicAdminBasePath } from '@/lib/adminBasePath';

/**
 * Points the page's web-app manifest at the Admin manifest under the current (secret) admin prefix.
 * The prefix is read from the URL in the browser, so it is never written into public JS or static HTML.
 */
export default function AdminManifestLink() {
  useEffect(() => {
    const href = `${getPublicAdminBasePath()}/manifest.webmanifest`;
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'manifest';
      document.head.appendChild(link);
    }
    if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  }, []);
  return null;
}
