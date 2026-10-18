/**
 * TEMPORARY wordmark treatment: "home" is set in Manrope ExtraBold and the X symbol is traced from
 * the supplied raster wordmark. It approximates — and must be replaced by — the original vector logo.
 */
type HomexLogoProps = {
  tone?: 'dark' | 'light';
  className?: string;
};

export const HOMEX_X_PATH =
  'M97.0 0.0 L97.0 20.4 L64.5 43.4 L51.7 30.9Z M0.0 0.8 L21.5 0.8 L47.2 30.9 L34.0 43.4Z M7.2 68.7 L33.6 46.8 L46.8 59.2 L7.2 90.2Z M64.9 46.8 L100.0 89.1 L75.1 89.1 L50.9 59.6Z';

export function HomexSymbol({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 90.2" className={className} aria-hidden focusable="false">
      <path d={HOMEX_X_PATH} fill="currentColor" />
    </svg>
  );
}

export default function HomexLogo({ tone = 'dark', className = '' }: HomexLogoProps) {
  return (
    <span
      role="img"
      aria-label="homeX"
      dir="ltr"
      className={`inline-flex select-none items-baseline font-sans font-extrabold leading-none tracking-[-0.045em] ${
        tone === 'light' ? 'text-white' : 'text-homex-charcoal'
      } ${className}`}
    >
      <span aria-hidden>home</span>
      <HomexSymbol className="ms-[0.02em] h-[0.74em] w-auto translate-y-[0.02em] text-homex-terracotta" />
    </span>
  );
}
