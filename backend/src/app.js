/* The Express app: CORS for the frontend, JSON body parsing, routes, JSON errors. */
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const routes = require('./routes');
const { HttpError } = require('./utils/errors');
const cache = require('./services/cache');

cache.start(); // Redis, when REDIS_URL is set (the site works the same without it, straight from Postgres)

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Railway / Vercel sit behind a proxy

// Only the frontend's own addresses may call the API from a browser (set ALLOWED_ORIGINS).
app.use(cors({
  origin(origin, cb) {
    if (!origin || env.allowedOrigins().includes(origin)) return cb(null, true);
    console.warn(`[cors] blocked origin ${String(origin).slice(0, 100)} (add it to ALLOWED_ORIGINS)`);
    cb(new HttpError(403, 'origin not allowed'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
// The problem statements the admin uploads (up to 10 MB each, sent as base64).
const fileJson = express.json({ limit: '14mb' });
app.use((req, res, next) => (
  req.method === 'POST' && /^\/api\/admin\/hackathon\/statements(\/[^/]+)?$/.test(req.path) ? fileJson(req, res, next) : next()));
// A bigger body only where it is needed: a bank statement, a file of race questions, and the payment screenshot from the team page.
const bigJson = express.json({ limit: '4mb' });
app.use((req, res, next) => (
  req.path === '/api/admin/payments/statement' || req.path === '/api/speedway/questions' || /^\/api\/teams\/[^/]+\/payments\/[^/]+\/submit$/.test(req.path)
    ? bigJson(req, res, next) : next()));
app.use(express.json({ limit: '64kb' })); // a form response with 4 people and a line-up fits easily

app.use('/api', routes);

app.use((req, res) => res.status(404).json({ error: 'not found' }));

// Every error leaves as { error: "..." } with the right status.
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'this file is too big' });
  const status = err instanceof HttpError ? err.status : 500;
  if (status === 500 && !(err instanceof HttpError)) console.error('[server] unexpected error:', err && err.message);
  const body = { error: status === 500 && !(err instanceof HttpError) ? 'server error' : err.message };
  if (err && err.extra && typeof err.extra === 'object') Object.assign(body, err.extra);
  res.status(status).json(body);
});

module.exports = app;
