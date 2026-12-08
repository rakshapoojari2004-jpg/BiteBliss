/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#080807',
        charcoal: '#11100E',
        raised: '#191714',
        surface: '#24211D',
        gold: {
          DEFAULT: '#C9A45C',
          light: '#E4C987',
          antique: '#A77D36',
          border: '#3A342A',
        },
        ivory: '#F4EBDD',
        cream: '#C9C0B2',
        taupe: '#928879',
        cocoa: '#3A241A',
        success: '#6E9B78',
        danger: '#D87970',
        warning: '#D9A441',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 8px 30px rgba(0, 0, 0, 0.45)',
        gold: '0 0 0 1px rgba(201, 164, 92, 0.28)',
      },
    },
  },
  plugins: [],
};
