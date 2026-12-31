import type { Config } from 'tailwindcss';

export default {
  content: ['./entrypoints/**/*.{html,tsx,ts}', './src/**/*.{tsx,ts}'],
  theme: {
    extend: {
      colors: {
        ink: '#14282b',
        accent: '#0f766e',
        mist: '#f0f7f5',
      },
    },
  },
  plugins: [],
} satisfies Config;
