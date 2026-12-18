import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // Each page has its own root layout and page engine, so cross-page links are deliberate full page loads.
    rules: { '@next/next/no-html-link-for-pages': 'off' },
  },
  {
    // The canvas/animation engines are ported 1:1 from the original site and kept as plain JS.
    ignores: ['.next/**', 'out/**', 'public/**', 'node_modules/**', 'next-env.d.ts', 'src/engine/**', 'src/components/reactbits/**'],
  },
];

export default config;
