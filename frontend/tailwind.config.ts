import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        relais: {
          50: '#eef7f6',
          100: '#d5ece9',
          500: '#1f8a7d',
          600: '#17736a',
          700: '#125c55',
          900: '#0b3632',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
