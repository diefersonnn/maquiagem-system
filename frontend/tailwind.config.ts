import type { Config } from 'tailwindcss'

/** Cores semânticas: os valores mudam no modo escuro (ver globals.css). */
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        card: token('card'),
        ink: token('ink'),
        muted: token('muted'),
        line: token('line'),
        brand: token('brand'),
        soft: token('soft'),
        onbrand: token('onbrand'),
        goldbg: token('goldbg'),
        goldink: token('goldink'),
        gold: '#e8a317',
      },
      fontFamily: {
        sans: ['var(--font-ui)', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'Times New Roman', 'serif'],
      },
      borderRadius: {
        card: '22px',
        sheet: '28px',
      },
      boxShadow: {
        card: '0 1px 2px rgb(33 20 26 / 0.04), 0 10px 28px -18px rgb(33 20 26 / 0.22)',
        sheet: '0 -16px 40px -16px rgb(0 0 0 / 0.3)',
      },
      keyframes: {
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        'sheet-up': 'sheet-up 240ms cubic-bezier(.2,.8,.2,1)',
        'fade-in': 'fade-in 180ms ease-out',
      },
    },
  },
  plugins: [],
}

export default config
