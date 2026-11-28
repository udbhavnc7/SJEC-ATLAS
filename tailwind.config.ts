import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        subtle: 'var(--border-subtle)',
        ink: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        atlas: {
          accent: 'var(--accent-primary)',
          'accent-hover': 'var(--accent-primary-hover)',
          confirmed: 'var(--status-confirmed)',
          estimated: 'var(--status-estimated)',
          unavailable: 'var(--status-unavailable)',
        },
      },
      borderRadius: {
        sheet: '1.25rem',
        card: '0.875rem',
      },
    },
  },
  plugins: [],
};

export default config;
