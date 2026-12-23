/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'] },
      colors: {
        bg: '#141414',
        panel: '#1a1a1a',
        panel2: '#202020',
        line: '#2a2a2a',
        gain: '#4ade80',
        loss: '#f87171',
        accent: '#a3e635',
      },
    },
  },
  plugins: [],
};
