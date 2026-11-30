import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Instrument Sans'", 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        atlasV2: ["'Noto Sans Variable'", 'system-ui', 'sans-serif'],
      },
      colors: {
        'v2-canvas': 'var(--atlas-v2-canvas)',
        'v2-surface': 'var(--atlas-v2-surface)',
        'v2-elevated': 'var(--atlas-v2-elevated)',
        'v2-border': 'var(--atlas-v2-border)',
        'v2-text': 'var(--atlas-v2-text)',
        'v2-text-secondary': 'var(--atlas-v2-text-secondary)',
        'v2-text-muted': 'var(--atlas-v2-text-muted)',
        'v2-accent': 'var(--atlas-v2-accent)',
        'v2-route': 'var(--atlas-v2-route)',
        'v2-success': 'var(--atlas-v2-success)',
        'v2-warning': 'var(--atlas-v2-warning)',
        'v2-danger': 'var(--atlas-v2-danger)',
        'v2-info': 'var(--atlas-v2-info)',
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
        'v2-sm': 'var(--atlas-v2-radius-sm)',
        'v2-md': 'var(--atlas-v2-radius-md)',
        'v2-lg': 'var(--atlas-v2-radius-lg)',
        'v2-sheet': 'var(--atlas-v2-radius-sheet)',
        'v2-pill': 'var(--atlas-v2-radius-pill)',
        sheet: '1.25rem',
        card: '0.875rem',
      },
      keyframes: {
        'slide-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        'slide-right-in': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'fade-in-up': {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'slide-up': 'slide-up 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
        'slide-right-in': 'slide-right-in 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
        'fade-in': 'fade-in 0.2s ease-out',
        'fade-in-up': 'fade-in-up 0.35s ease-out',
        'scale-in': 'scale-in 0.2s ease-out',
        shimmer: 'shimmer 1.8s ease-in-out infinite',
      },
      backdropBlur: {
        xs: '2px',
      },
      spacing: {
        'v2-1': 'var(--atlas-v2-space-1)',
        'v2-2': 'var(--atlas-v2-space-2)',
        'v2-3': 'var(--atlas-v2-space-3)',
        'v2-4': 'var(--atlas-v2-space-4)',
        'v2-6': 'var(--atlas-v2-space-6)',
        'v2-8': 'var(--atlas-v2-space-8)',
        'v2-12': 'var(--atlas-v2-space-12)',
      },
      zIndex: {
        'v2-map': 'var(--atlas-v2-z-map)',
        'v2-marker': 'var(--atlas-v2-z-marker)',
        'v2-route': 'var(--atlas-v2-z-route)',
        'v2-chrome': 'var(--atlas-v2-z-chrome)',
        'v2-sheet': 'var(--atlas-v2-z-sheet)',
        'v2-modal': 'var(--atlas-v2-z-modal)',
        'v2-toast': 'var(--atlas-v2-z-toast)',
      },
    },
  },
  plugins: [],
};

export default config;
