/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        shell: '#0D1117',
        surface: '#161B22',
        borderc: '#30363D',
        accent: '#7C3AED',
        success: '#3FB950',
        warning: '#D29922',
        danger: '#F85149',
      },
    },
  },
  plugins: [],
};
