/** @type {import('tailwindcss').Config} */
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
        // Storefront semantic palette (IM ZONE premium retail)
        store: {
          navy: '#12384F',
          wood: '#8B5A2B',
          ivory: '#F5F2EC',
          ink: '#1A1A1A',
          muted: '#6B7280',
          divider: '#E7E1D8',
        },
        // Primary brand — deep navy blue
        brand: {
          50:  '#f0f5fb',
          100: '#d6e4f5',
          200: '#adc8eb',
          300: '#7aadd9',
          400: '#4d8ec4',
          500: '#2d6fa8',
          600: '#1e5080',  // nav, focus, accents
          700: '#1e3a5f',  // primary buttons, active states
          800: '#162c49',
          900: '#0e1f33',
          950: '#090f1a',
        },
        // Warm wooden brown — accent
        wood: {
          50:  '#fdf8f0',
          100: '#f9ead3',
          200: '#f0d0a0',
          300: '#e4b56d',
          400: '#d49a40',
          500: '#c4821a',
          600: '#a66c10',  // accent buttons, eyebrows, savings
          700: '#8a5a0e',
          800: '#6e480c',
          900: '#52370a',
        },
        // Off-white / ivory — backgrounds
        ivory: {
          50:  '#F5F2EC',
          100: '#f5f5ef',
          200: '#ebebdf',
          300: '#deded0',
        },
        // Keep legacy navy shades
        navy: {
          50:  '#f0f5fb',
          100: '#d6e4f5',
          200: '#adc8eb',
          600: '#1e5080',
          700: '#1e3a5f',
          800: '#162c49',
          900: '#0e1f33',
          950: '#090f1a',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgb(0 0 0 / 0.07), 0 1px 2px -1px rgb(0 0 0 / 0.07)',
        'card-hover': '0 4px 16px 0 rgb(0 0 0 / 0.10), 0 2px 4px -1px rgb(0 0 0 / 0.06)',
        'navy-glow': '0 0 0 3px rgba(30, 58, 95, 0.12)',
        'wood-glow': '0 0 0 3px rgba(139, 90, 43, 0.18)',
      },
    },
  },
  plugins: [],
};
