/**
 * Dot colors for color names used in the catalogue (English and Arabic). "Black/Copper" gives two tones.
 * An unknown name gets a neutral tone; the dot's label always carries the real name.
 */
const SWATCH: Record<string, string> = {
  black: '#1c1c1c', 'أسود': '#1c1c1c',
  white: '#ffffff', 'أبيض': '#ffffff',
  red: '#c62828', 'أحمر': '#c62828',
  blue: '#1e5bb8', 'أزرق': '#1e5bb8', navy: '#1f2a4d', 'كحلي': '#1f2a4d',
  green: '#3f7d4e', 'أخضر': '#3f7d4e', mint: '#a8d8c0', 'نعناعي': '#a8d8c0',
  pink: '#e8a3b8', 'وردي': '#e8a3b8', 'بمبي': '#e8a3b8',
  purple: '#6d4c9f', 'بنفسجي': '#6d4c9f',
  yellow: '#f2c230', 'أصفر': '#f2c230', orange: '#e67e22', 'برتقالي': '#e67e22',
  brown: '#6b4a35', 'بني': '#6b4a35',
  beige: '#d9c7a7', 'بيج': '#d9c7a7', cream: '#efe6cf', 'كريمي': '#efe6cf', ivory: '#f4efe1',
  grey: '#8a8d91', gray: '#8a8d91', 'رمادي': '#8a8d91',
  silver: '#c0c4c8', 'فضي': '#c0c4c8', chrome: '#c9ced3', inox: '#b9bec3', steel: '#a9aeb3', stainless: '#a9aeb3',
  metal: '#9ea3a8', 'ميتال': '#9ea3a8', 'معدني': '#9ea3a8', titanium: '#5d6166', 'تيتانيوم': '#5d6166',
  gold: '#c9a646', 'ذهبي': '#c9a646', copper: '#b8733e', 'نحاسي': '#b8733e', bronze: '#8c6239', 'برونزي': '#8c6239',
  platinum: '#a7a9ac', 'بلاتيني': '#a7a9ac', graphite: '#41444a', 'جرافيت': '#41444a',
};

const NEUTRAL = '#d4d0c8';

function toneOf(part: string): string {
  const p = part.trim().toLowerCase();
  if (SWATCH[p]) return SWATCH[p];
  // Multi-word names ("Platinum Grey", "Titanium Black", "Rose Gold"): use the last known word.
  const words = p.split(/[\s-]+/).reverse();
  for (const w of words) if (SWATCH[w]) return SWATCH[w];
  return NEUTRAL;
}

/** One or two CSS colors for a color name ("Black/Copper" -> two). */
export function swatchTones(name: string): string[] {
  const parts = name.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 2);
  return (parts.length ? parts : [name]).map(toneOf);
}

/** CSS background for a dot: flat, or split diagonally for two tones. */
export function swatchBackground(name: string): string {
  const [a, b] = swatchTones(name);
  return b && b !== a ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a;
}
