/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./index.html"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#edfcf2',
          100: '#d5f7e1',
          200: '#aef0c7',
          300: '#75e3a3',
          400: '#38d076', // Primary logo green
          500: '#2bb965',
          600: '#1f964f',
          700: '#1a7741',
          800: '#185f36',
          900: '#164e2e',
          950: '#072b17',
          DEFAULT: '#38d076',
        },
      },
    },
  },
  plugins: [],
};
