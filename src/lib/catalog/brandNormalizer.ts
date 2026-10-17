/**
 * Brand extraction for imports + rebuild scripts — phrase-first ordering, no fake brands.
 */

import { isDeniedPublicBrand, sanitizeBrandForStore } from '@/lib/brandDisplay';

/** Multi-word / distinctive brands must sort before ambiguous short tokens (e.g. LG). */
export const NAME_BRAND_RULES: { pattern: RegExp; brand: string }[] = [
  { pattern: /\bBlack\s*[+＋]\s*Decker\b/i, brand: 'Black+Decker' },
  { pattern: /\bBlack\s+(?:and|&|\+)\s+Decker\b/i, brand: 'Black+Decker' },
  { pattern: /\bRussell\s+Hobbs\b/i, brand: 'Russell Hobbs' },
  { pattern: /\bBlue\s+Rose\b/i, brand: 'Blue Rose' },
  { pattern: /\bAl\s+Fayomi\b/i, brand: 'Al Fayomi' },
  { pattern: /\bSegafredo\b/i, brand: 'Segafredo' },
  { pattern: /\bDolce\s*Gusto\b/i, brand: 'Dolce Gusto' },
  { pattern: /\bDe['’]?Longhi\b/i, brand: 'De’Longhi' },
  { pattern: /\bKärcher\b/i, brand: 'Kärcher' },
  { pattern: /\bKarcher\b/i, brand: 'Kärcher' },
  { pattern: /\bBaByliss\b/i, brand: 'BaByliss' },
  { pattern: /\bKitchenAid\b/i, brand: 'KitchenAid' },
  { pattern: /\bRussell\b/i, brand: 'Russell Hobbs' },
  { pattern: /\bSamsung\b/i, brand: 'Samsung' },
  { pattern: /\bPhilips\b/i, brand: 'Philips' },
  { pattern: /\bPanasonic\b/i, brand: 'Panasonic' },
  { pattern: /\bKenwood\b/i, brand: 'Kenwood' },
  { pattern: /\bKr[cuü]ps\b/i, brand: 'Krups' },
  { pattern: /\bMoulinex\b/i, brand: 'Moulinex' },
  { pattern: /\bTefal\b/i, brand: 'Tefal' },
  { pattern: /\bBraun\b/i, brand: 'Braun' },
  { pattern: /\bBosch\b/i, brand: 'Bosch' },
  { pattern: /\bToshiba\b/i, brand: 'Toshiba' },
  { pattern: /\bHoover\b/i, brand: 'Hoover' },
  { pattern: /\bFresh\b/i, brand: 'Fresh' },
  { pattern: /\bTornado\b/i, brand: 'Tornado' },
  { pattern: /\bMienta\b/i, brand: 'Mienta' },
  { pattern: /\bAriston\b/i, brand: 'Ariston' },
  { pattern: /\bBeurer\b/i, brand: 'Beurer' },
  { pattern: /\bArzum\b/i, brand: 'Arzum' },
  { pattern: /\bArshia\b/i, brand: 'Arshia' },
  { pattern: /\bBeko\b/i, brand: 'Beko' },
  { pattern: /\bSokany\b/i, brand: 'Sokany' },
  { pattern: /\bWahl\b/i, brand: 'Wahl' },
  { pattern: /\bOraimo\b/i, brand: 'Oraimo' },
  { pattern: /\bDavidoff\b/i, brand: 'Davidoff' },
  { pattern: /\bTank\b/i, brand: 'Tank' },
  { pattern: /\bSonai\b/i, brand: 'Sonai' },
  { pattern: /\bTecno\b/i, brand: 'Tecno' },
  { pattern: /\bBlack\s+Stone\b/i, brand: 'Black Stone' },
  { pattern: /\bBonjorno\b/i, brand: 'Bonjorno' },
  { pattern: /\bAbu\s+Auf\b/i, brand: 'Abu Auf' },
  { pattern: /\bStarbucks\b/i, brand: 'Starbucks' },
  { pattern: /\bCosta\b/i, brand: 'Costa' },
  { pattern: /\bNespresso\b/i, brand: 'Nespresso' },
  { pattern: /\bLavazza\b/i, brand: 'Lavazza' },
  { pattern: /\billy\b/i, brand: 'illy' },
  { pattern: /\bKimbo\b/i, brand: 'Kimbo' },
  { pattern: /\bCaffitaly\b/i, brand: 'Caffitaly' },
  { pattern: /\bHervy\b/i, brand: 'Hervy' },
  { pattern: /\bIDO\b(?![a-z])/i, brand: 'IDO' },
  { pattern: /\bLG\b(?![a-z])/i, brand: 'LG' },
  { pattern: /\bBabyliss\b/i, brand: 'BaByliss' },
];

function widenArabic(s: string) {
  return s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}

export function inferBrandFromTitle(title: string | null | undefined): string | null {
  const raw = `${title ?? ''}`.trim();
  if (!raw) return null;
  const blob = `${widenArabic(raw)} ${raw}`;
  for (const { pattern, brand } of NAME_BRAND_RULES) {
    if (pattern.test(blob)) {
      const clean = sanitizeBrandForStore(brand);
      if (clean && !isDeniedPublicBrand(clean)) return clean;
    }
  }
  return null;
}
