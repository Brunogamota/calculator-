import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#161419',
        surface: '#1e1c22',
        'surface-2': '#1a1820',
        border: '#2a2730',
        accent: '#f72662',
        'accent-hover': '#d81e54',
        text: '#f0eef5',
        muted: '#9a98a0',
      },
      fontFamily: {
        sans: ['Archivo', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
