'use client';

/**
 * Browser side of Geidea Checkout V2 (hosted popup). The popup result is only a hint for the UI:
 * payment is confirmed exclusively by the server (/api/store/payments/geidea/status).
 */
const SCRIPT_ID = 'geidea-checkout-sdk';
const ALLOWED_SCRIPT = /^https:\/\/www\.merchant\.geidea\.net\/hpp\/geideaCheckout\.min\.js$/;

type GeideaCheckoutCtor = new (
  onSuccess: (data: unknown) => void,
  onError: (data: unknown) => void,
  onCancel: (data: unknown) => void,
) => { startPayment: (sessionId: string) => void };

declare global {
  interface Window { GeideaCheckout?: GeideaCheckoutCtor }
}

export function loadGeideaScript(src: string): Promise<GeideaCheckoutCtor> {
  if (!ALLOWED_SCRIPT.test(src)) return Promise.reject(new Error('SCRIPT_NOT_ALLOWED'));
  if (window.GeideaCheckout) return Promise.resolve(window.GeideaCheckout);
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    const done = () => (window.GeideaCheckout ? resolve(window.GeideaCheckout) : reject(new Error('SDK_MISSING')));
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', () => reject(new Error('SDK_LOAD_FAILED')), { once: true });
    if (!existing) {
      script.id = SCRIPT_ID;
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
    window.setTimeout(() => reject(new Error('SDK_TIMEOUT')), 20_000);
  });
}

export type PopupResult = 'success' | 'error' | 'cancel';

/** Opens the hosted payment popup and resolves when the shopper finishes, fails or closes it. */
export async function openGeideaPopup(scriptUrl: string, sessionId: string): Promise<PopupResult> {
  const Ctor = await loadGeideaScript(scriptUrl);
  return new Promise<PopupResult>((resolve) => {
    let settled = false;
    const finish = (r: PopupResult) => {
      if (settled) return;
      settled = true;
      resolve(r);
    };
    const checkout = new Ctor(() => finish('success'), () => finish('error'), () => finish('cancel'));
    checkout.startPayment(sessionId);
  });
}
