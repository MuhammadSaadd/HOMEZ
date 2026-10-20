/** Optional env-driven contact/display values for the storefront — no placeholders when unset. */

/** NEXT_PUBLIC_* values are inlined at build time only for STATIC `process.env.NAME` references (not `process.env[name]`). */
function clean(v: string | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Egyptian mobile digits for display, e.g. 01xxxxxxxx | set NEXT_PUBLIC_STORE_PHONE in .env.local */
export const STORE_PHONE_DISPLAY = clean(process.env.NEXT_PUBLIC_STORE_PHONE) || '01101121118'; // client-confirmed: works for calls and WhatsApp

/** Full HTTPS link to WhatsApp chat, e.g. https://wa.me/20xxxx | set NEXT_PUBLIC_WHATSAPP_URL */
export const WHATSAPP_CHAT_URL = clean(process.env.NEXT_PUBLIC_WHATSAPP_URL) || 'https://wa.me/201101121118';

/** Public support email — shown only when set */
export const STORE_EMAIL_DISPLAY = clean(process.env.NEXT_PUBLIC_STORE_EMAIL);

export function storePhoneHref(): string | null {
  const raw = STORE_PHONE_DISPLAY.replace(/\s/g, '');
  if (!raw) return null;
  if (/^01\d{9}$/.test(raw)) return `tel:${raw}`;
  return /^\+?\d{8,}$/.test(raw.replace(/\+/g, '')) ? `tel:${raw}` : null;
}

/**
 * Ordering kill switch (UI + API). Stays OFF until a tested order-management channel exists.
 * Set NEXT_PUBLIC_ORDERING_ENABLED=true to open cart/checkout; the checkout API checks the same flag.
 */
export const ORDERING_ENABLED = clean(process.env.NEXT_PUBLIC_ORDERING_ENABLED) === 'true';

/** Contact form is shown only when submissions go to a monitored destination. */
export const CONTACT_FORM_ENABLED = clean(process.env.NEXT_PUBLIC_CONTACT_FORM_ENABLED) === 'true';

/** Client-supplied business address ("125" is the building number, not a charge). */
export const STORE_ADDRESS_AR = '125، تعاونيات سموحة، الإسكندرية';
export const STORE_ADDRESS_EN = '125, Taawoneyat Smouha, Alexandria, Egypt';
