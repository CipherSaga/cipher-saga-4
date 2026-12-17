const { default: flattenColorPalette } = require('tailwindcss/lib/util/flattenColorPalette');

function addVariablesForColors({ addBase, theme }) {
  const allColors = flattenColorPalette(theme('colors'));
  addBase({
    ':root': Object.fromEntries(Object.entries(allColors).map(([key, val]) => [`--${key}`, val])),
  });
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: { extend: {} },
  plugins: [require('daisyui'), require('@tailwindcss/aspect-ratio'), addVariablesForColors],
  daisyui: {
    themes: [{
      sunset: {
        ...require('daisyui/src/theming/themes').night,
        'base-100': '#00000026',
        primary: '#b840e0ff',
      },
    }],
  },
};
