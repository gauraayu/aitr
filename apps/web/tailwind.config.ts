import type { Config } from 'tailwindcss';
export default {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        indigo: { DEFAULT: '#373486', deep: '#25225F', navy: 'rgb(var(--c-navy) / <alpha-value>)', soft: 'rgb(var(--c-indigo-soft) / <alpha-value>)', 50: '#F0F0FA', 100: '#E1E0F5', 200: '#C4C2EB', 500: '#4B47A8', 600: '#373486', 700: '#2E2B73', 800: '#25225F', 900: '#191D40' },
        gog: { DEFAULT: '#479C55', light: '#8BCB59', soft: 'rgb(var(--c-gog-soft) / <alpha-value>)' },
        ink: { DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)', muted: 'rgb(var(--c-ink-muted) / <alpha-value>)', line: 'rgb(var(--c-ink-line) / <alpha-value>)', bg: 'rgb(var(--c-ink-bg) / <alpha-value>)' },
        ok: '#16A34A', warn: '#D97706', bad: '#DC2626', info: '#2563EB',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(25,29,64,.06), 0 1px 3px rgba(25,29,64,.04)' },
    },
  },
  plugins: [],
} satisfies Config;
