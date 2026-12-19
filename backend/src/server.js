/* Local / long-running server entry: `npm start` (or `npm run dev`). */
require('dotenv').config(); // reads backend/.env if present
const app = require('./app');
const env = require('./config/env');
const db = require('./db');

if (require('./services/stress.service').on()) {
  console.warn('[startup] STRESS TEST LOGIN IS ON (STRESS_TEST_SECRET is set). Use this only in the test environment, never on the live site.');
}
if (!env.formSecret()) console.warn('[startup] missing environment variable: FORM_SECRET. The Google Sheet cannot send registrations until it is set.');

// Create the database tables now (safe to repeat). Requests also do this if it failed here.
if (env.databaseUrl()) {
  db.ensureSchema().catch(() => { /* already logged; retried on the next request */ });
} else {
  console.warn('[startup] missing environment variable: DATABASE_URL. Every route that needs the database answers 500 until it is set.');
}

const port = env.port();
app.listen(port, () => console.log(`[startup] Astranova API on http://localhost:${port}/api`));
