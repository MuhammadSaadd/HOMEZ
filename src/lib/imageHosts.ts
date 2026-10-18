/**
 * Which image URLs may go through the Next.js image optimizer.
 *
 * Allowed: same-origin paths, the project's Supabase Storage public bucket, and any host listed in
 * NEXT_PUBLIC_IMAGE_HOSTS (comma-separated, `host[:port]`). Everything else (legacy external URLs from
 * old imports) is rendered as a plain image and is never proxied. `next.config.js` builds
 * `images.remotePatterns` from the same two env sources, so the two lists cannot drift apart.
 */
export function allowedImageHosts(): string[] {
  const hosts = new Set<string>();
  try {
    const supa = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (supa) hosts.add(new URL(supa).host);
  } catch {
    /* ignore malformed env */
  }
  for (const h of (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? '').split(',')) {
    const t = h.trim();
    if (t) hosts.add(t);
  }
  return Array.from(hosts);
}

export function isOptimizableImageUrl(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    const u = new URL(src);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return allowedImageHosts().includes(u.host);
  } catch {
    return false;
  }
}
