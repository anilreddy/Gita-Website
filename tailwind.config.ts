import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{html,js,svelte,ts}'],
  theme: {
    extend: {
      colors: {
        midnight: 'var(--color-midnight)',
        gold: 'var(--color-gold)',
        ivory: 'var(--color-ivory)',
        sand: 'var(--color-sand)',
        krishna: 'var(--color-krishna)',
        bronze: 'var(--color-bronze)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        error: 'var(--color-error)'
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        body: ['var(--font-body)', 'Arial', 'sans-serif'],
        sanskrit: ['var(--font-sanskrit)', 'Noto Serif Devanagari', 'serif']
      },
      maxWidth: { reading: '47.5rem', content: '80rem' },
      boxShadow: {
        soft: 'var(--shadow-soft)',
        lift: 'var(--shadow-lift)'
      },
      borderRadius: { card: 'var(--radius-card)' }
    }
  },
  plugins: []
} satisfies Config;
