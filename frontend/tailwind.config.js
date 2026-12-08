/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        navy: {
          950: '#060919',
          900: '#0b1026',
          800: '#111836',
          700: '#1a244d',
        },
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(139, 92, 246, 0.35)',
      },
    },
  },
  plugins: [],
};
