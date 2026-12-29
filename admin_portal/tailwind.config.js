import baseConfig from '../frontend/tailwind.config.js';

/** @type {import('tailwindcss').Config} */
export default {
  ...baseConfig,
  content: [
    './index.html',
    './main.tsx',
    '../frontend/src/components/**/*.{js,ts,jsx,tsx}',
    '../frontend/src/pages/admin/**/*.{js,ts,jsx,tsx}',
    '../frontend/src/lib/**/*.{js,ts,jsx,tsx}',
  ],
};
