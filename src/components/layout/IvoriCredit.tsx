export const IVORI_URL = 'https://www.ivoridigitals.com/';

/** Footer attribution; covered by tests/footer-attribution.test.ts. */
export default function IvoriCredit({ className = '' }: { className?: string }) {
  return (
    <p className={className} dir="ltr">
      Powered by{' '}
      <a
        href={IVORI_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Ivori Digitals
      </a>
    </p>
  );
}
