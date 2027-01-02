/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        poppins: ['"Poppins"', 'sans-serif'],
        fredoka: ['"Fredoka"', '"Baloo 2"', 'sans-serif'],
        nunito: ['"Nunito Sans"', '"Poppins"', 'sans-serif'],
        baloo: ['"Baloo 2"', 'sans-serif'],
      },
      animation: {
        'pulse-glow': 'pulseGlow 2.8s ease-in-out infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 24px rgba(255, 92, 168, 0.45)' },
          '50%': { boxShadow: '0 0 46px rgba(56, 189, 248, 0.7)' },
        },
      },
    },
  },
  plugins: [],
};
