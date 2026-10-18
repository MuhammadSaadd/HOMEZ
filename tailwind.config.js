/** @type {import('tailwindcss').Config} */

/**
 * homeX design tokens. Brand palette (brochure): charcoal #182B2D, petrol #243F42,
 * terracotta #C7644F, warm stone #EAE4DB. Legacy token names (store/brand/wood/ivory/navy)
 * are kept and remapped so existing markup inherits the new identity.
 *
 * Contrast notes (WCAG 2.x):
 * - terracotta #C7644F is for fills, icons, rules and large display type only (3.9:1 on white).
 * - terracotta-ink #9C4936 is for small text on light surfaces (5.6:1 on paper, 4.9:1 on stone).
 * - terracotta-soft #E39A85 is for text on charcoal/petrol (6.5:1 / 5.0:1).
 */
const charcoalScale = {
  50: '#F7F5F1',
  100: '#EFECE6',
  200: '#E2DDD4',
  300: '#CCC5BA',
  400: '#8F9894',
  500: '#5F6B69',
  600: '#4A5655',
  700: '#364342',
  800: '#243133',
  900: '#182B2D',
  950: '#0F1D1F',
};

const petrolScale = {
  50: '#EEF3F2',
  100: '#D5E1E0',
  200: '#ABC3C1',
  300: '#7FA29F',
  400: '#57807D',
  500: '#3A6461',
  600: '#2D5053',
  700: '#243F42',
  800: '#1D3437',
  900: '#182B2D',
  950: '#0F1D1F',
};

const terracottaScale = {
  50: '#FBF1EE',
  100: '#F5DDD5',
  200: '#EBBBAD',
  300: '#E39A85',
  400: '#D57C66',
  500: '#C7644F',
  600: '#9C4936',
  700: '#823C2D',
  800: '#683024',
  900: '#4E241B',
};

module.exports = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/context/**/*.{js,ts,jsx,tsx}',
    './src/lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        homex: {
          charcoal: '#182B2D',
          petrol: '#243F42',
          terracotta: '#C7644F',
          'terracotta-ink': '#9C4936',
          'terracotta-soft': '#E39A85',
          stone: '#EAE4DB',
          paper: '#F7F4EF',
        },
        // Storefront semantic palette (homeX)
        store: {
          navy: '#182B2D', // charcoal: headings, dark surfaces
          petrol: '#243F42',
          wood: '#9C4936', // terracotta ink: small accent text on light surfaces
          terracotta: '#C7644F',
          ivory: '#F7F4EF', // page background (paper)
          stone: '#EAE4DB',
          ink: '#182B2D',
          muted: '#556566',
          divider: '#E2DACE',
        },
        brand: petrolScale,
        navy: petrolScale,
        wood: terracottaScale,
        terracotta: terracottaScale,
        ivory: {
          50: '#F7F4EF',
          100: '#F1ECE4',
          200: '#EAE4DB',
          300: '#DDD4C7',
        },
        // Warm, charcoal-tinted neutrals replace the cool default grays across store and admin.
        gray: charcoalScale,
        slate: charcoalScale,
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        arabic: ['var(--font-arabic)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(24 43 45 / 0.06)',
        'card-hover': '0 6px 18px -6px rgb(24 43 45 / 0.16)',
        'navy-glow': '0 0 0 3px rgb(36 63 66 / 0.14)',
        'wood-glow': '0 0 0 3px rgb(199 100 79 / 0.24)',
      },
    },
  },
  plugins: [],
};
