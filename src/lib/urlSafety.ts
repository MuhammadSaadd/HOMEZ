export function safeHref(url: string | null | undefined, fallback = '/'): string {
  const raw = (url ?? '').trim();
  if (!raw) return fallback;

  const lower = raw.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return fallback;
  }

  if (raw.startsWith('//')) return fallback;

  if (raw.startsWith('/')) return raw;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return raw;
  } catch {
    return fallback;
  }

  return fallback;
}
