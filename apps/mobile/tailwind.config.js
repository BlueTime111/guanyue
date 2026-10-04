/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: '#F6F4EE',
        card: '#FFFEFA',
        text: '#232E28',
        'text-2': '#5E5A50',
        'text-3': '#66625A',
        accent: '#345E48',
        line: '#E4DFD3',
      },
    },
  },
  plugins: [],
};
