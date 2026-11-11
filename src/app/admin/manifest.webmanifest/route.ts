import { NextResponse } from 'next/server';

/**
 * Installable Admin manifest, served only under the secret admin prefix (middleware lets it through without a
 * session so the browser can read it). URLs are relative to this file, so the secret path is never written into a
 * public file; it contains no credentials. No service worker is registered: nothing private is cached offline.
 */
export function GET() {
  const manifest = {
    id: './',
    name: 'homeX Admin',
    short_name: 'homeX Admin',
    description: 'homeX store administration',
    start_url: './dashboard',
    scope: './',
    display: 'standalone',
    orientation: 'any',
    background_color: '#182B2D',
    theme_color: '#182B2D',
    icons: [
      { src: '/brand/admin-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/admin-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/admin-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new NextResponse(JSON.stringify(manifest), {
    headers: {
      'content-type': 'application/manifest+json; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'x-robots-tag': 'noindex',
    },
  });
}
