import type { NextConfig } from 'next';

/**
 * The site is exported as plain static files (`out/`): fast, cacheable, and every page's
 * content is in the HTML for search engines. `server.mjs` serves `out/` in production.
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: false,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
