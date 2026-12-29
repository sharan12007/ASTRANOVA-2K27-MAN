/**
 * Production server for the exported site (`out/`). No dependencies.
 *
 * Clean addresses: pages are shown without ".html" in the address bar.
 *   /                 → index.html
 *   /about            → about.html          (/about.html     → 301 /about)
 *   /committee        → committee.html      (/committee.html → 301 /committee)
 *   /profile, /contact, /passes             (same rule)
 *   /team, /ticket, /scanner, /results, /admin → the staff and team QR pages from public/ (same rule)
 *   /privacy-policy/  → privacy-policy.html (/privacy-policy, /privacy-policy.html, /privacy.html → 301 /privacy-policy/)
 *   /index.html       → 301 /
 * Old links that end in .html keep working: they are sent (301, query kept) to the address without it.
 * syntaxspeedway.astranova2k27.com is the race of Syntax Speedway and nothing else: / is /speedway, with /speedway-board and
 *   /speedway-control beside it. Its other pages are sent to the main site. /speedway… also works on the main site, and is
 *   sent to the race address only once SPEEDWAY_REDIRECT=on is set: set it after that address and its sign-in were tried.
 * Anything else is served from out/ if it exists, otherwise out/404.html with status 404.
 *
 * Run: `npm run build && npm start` (PORT defaults to 3000; Railway sets it for you).
 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'out');
const PORT = Number(process.env.PORT) || 3000;

const PAGES = {
  '/': 'index.html',
  '/privacy-policy/': 'privacy-policy.html',
};
const REDIRECTS = {
  '/index.html': '/',
  '/privacy-policy': '/privacy-policy/',
  '/privacy-policy.html': '/privacy-policy/',
  '/privacy-policy/index.html': '/privacy-policy/',
  '/privacy.html': '/privacy-policy/',
  '/privacy': '/privacy-policy/',
};
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()', // camera: staff QR scanner
};

function fileFor(pathname) {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
  const full = join(ROOT, rel);
  if (full !== ROOT && !full.startsWith(ROOT + sep)) return null; // no path traversal
  try {
    return statSync(full).isFile() ? full : null;
  } catch {
    return null;
  }
}

function send(res, req, status, file) {
  const ext = extname(file);
  const immutable = file.includes(`${sep}_next${sep}static${sep}`);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': immutable
      ? 'public, max-age=31536000, immutable'
      : ext === '.html'
        ? 'public, max-age=0, must-revalidate'
        : 'public, max-age=86400',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

// One address only: a Google sign-in belongs to one web address, so the Railway address and www
// are sent to https://astranova2k27.com (permanent redirect, path and query kept).
// An address typed without https:// still works (e.g. "my-api.up.railway.app").
const url = (v) => {
  const s = String(v || '').trim().replace(/\/+$/, '');
  return !s || /^https?:\/\//i.test(s) ? s : 'https://' + s;
};
const SITE = url(process.env.NEXT_PUBLIC_SITE_URL) || 'https://astranova2k27.com';
const OTHER_HOSTS = new Set(
  (process.env.REDIRECT_HOSTS || 'astranova2k27-production.up.railway.app,www.astranova2k27.com')
    .split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
);
const RACE_HOST = 'syntaxspeedway.astranova2k27.com';
const RACE_PAGES = { '/': 'speedway.html', '/speedway-board': 'speedway-board.html', '/speedway-control': 'speedway-control.html' };
/** → the page file to send, or the address to go to; null = as on the main site */
function race(host, path, search) {
  const name = path.replace(/\.html$/, '');
  const page = name === '/speedway' ? '/' : RACE_PAGES[name] ? name : null;
  if (host !== RACE_HOST) {
    const moved = page && name !== '/' && host === new URL(SITE).hostname && process.env.SPEEDWAY_REDIRECT === 'on';
    return moved ? { to: `https://${RACE_HOST}${page}${search}` } : null;
  }
  if (page) return page === path ? { file: join(ROOT, RACE_PAGES[page]) } : { to: page + search };
  return extname(path) && !path.endsWith('.html') ? null : { to: SITE + path + search }; // scripts, fonts and pictures stay
}

createServer((req, res) => {
  const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
  if (OTHER_HOSTS.has(host)) {
    res.writeHead(301, { ...SECURITY_HEADERS, Location: SITE + (req.url || '/') });
    return res.end();
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  const url = new URL(req.url || '/', 'http://localhost');
  const path = url.pathname;

  const at = race(host, path, url.search);
  if (at) {
    if (at.file) return send(res, req, 200, at.file);
    res.writeHead(302, { ...SECURITY_HEADERS, Location: at.to });
    return res.end();
  }
  if (REDIRECTS[path]) {
    res.writeHead(301, { ...SECURITY_HEADERS, Location: REDIRECTS[path] + url.search });
    return res.end();
  }
  // /about.html → /about (the page itself is still the .html file)
  if (/^\/[a-z0-9-]+\.html$/i.test(path) && path !== '/404.html' && fileFor(path)) {
    res.writeHead(301, { ...SECURITY_HEADERS, Location: path.slice(0, -5) + url.search });
    return res.end();
  }
  const clean = /^\/[a-z0-9-]+$/i.test(path) && path !== '/404' ? fileFor(path + '.html') : null;
  const page = PAGES[path] ? join(ROOT, PAGES[path]) : clean || fileFor(path);
  if (page) return send(res, req, 200, page);
  send(res, req, 404, join(ROOT, '404.html'));
}).listen(PORT, () => console.log(`[astranova-web] serving ${ROOT} on http://localhost:${PORT}`));
