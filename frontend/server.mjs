/**
 * Production server for the exported site (`out/`). No dependencies.
 *
 * Keeps every URL the old static site used, so links and Google's index keep working:
 *   /                 → index.html
 *   /about.html       → about.html          (/about        → 301 /about.html)
 *   /committee.html   → committee.html      (/committee    → 301 /committee.html)
 *   /profile.html     → profile.html        (/profile      → 301 /profile.html)
 *   /contact.html     → contact.html        (/contact      → 301 /contact.html)
 *   /privacy-policy/  → privacy-policy.html (/privacy-policy, /privacy-policy.html, /privacy.html → 301 /privacy-policy/)
 *   /index.html       → 301 /
 *   /passes.html      → passes.html         (/passes       → 301 /passes.html): the pass desk (Google Forms)
 *   team.html, ticket.html, scanner.html, results.html, admin.html (and css/, js/) come from public/:
 *   the team QR and staff pages, served as they are.
 * Anything else is served from out/ if it exists, otherwise out/404.html with status 404.
 *
 * Run: `npm run build && npm start` (PORT defaults to 3000; Railway sets it for you).
 */
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'out');
const PORT = Number(process.env.PORT) || 3000;

const PAGES = {
  '/': 'index.html',
  '/about.html': 'about.html',
  '/committee.html': 'committee.html',
  '/profile.html': 'profile.html',
  '/contact.html': 'contact.html',
  '/passes.html': 'passes.html',
  '/privacy-policy/': 'privacy-policy.html',
};
const REDIRECTS = {
  '/index.html': '/',
  '/about': '/about.html',
  '/committee': '/committee.html',
  '/profile': '/profile.html',
  '/contact': '/contact.html',
  '/passes': '/passes.html',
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
// public/js/config.js (used by team, scanner, results and admin pages) gets the same addresses as the Next pages.
const API_BASE = url(process.env.NEXT_PUBLIC_API_BASE);
function sendConfigJs(res, req) {
  let js = readFileSync(join(ROOT, 'js', 'config.js'), 'utf8');
  js = js.replace("var SITE = 'https://astranova2k27.com';", 'var SITE = ' + JSON.stringify(SITE) + ';');
  if (API_BASE) js = js.replace(/apiBase: local \? 'http:\/\/localhost:4000' : '[^']*'/, "apiBase: local ? 'http://localhost:4000' : " + JSON.stringify(API_BASE));
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': TYPES['.js'], 'Cache-Control': 'public, max-age=0, must-revalidate' });
  res.end(req.method === 'HEAD' ? undefined : js);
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

  if (REDIRECTS[path]) {
    res.writeHead(301, { ...SECURITY_HEADERS, Location: REDIRECTS[path] + url.search });
    return res.end();
  }
  if (path === '/js/config.js') return sendConfigJs(res, req);
  const page = PAGES[path] ? join(ROOT, PAGES[path]) : fileFor(path);
  if (page) return send(res, req, 200, page);
  send(res, req, 404, join(ROOT, '404.html'));
}).listen(PORT, () => console.log(`[astranova-web] serving ${ROOT} on http://localhost:${PORT}`));
