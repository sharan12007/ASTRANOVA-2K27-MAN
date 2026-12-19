/* ==================================================================
   Environment config. Values come from the process environment
   (a local .env file via dotenv in server.js, or the host's settings).
   Missing variables are reported by NAME only, never by value.
   ================================================================== */
const DEFAULT_ORIGINS = [
  'https://astranova2k27.com',
  'https://www.astranova2k27.com',
  'https://astranova2k27-production.up.railway.app',
  'https://astranova2k27.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:8080',
  'http://127.0.0.1:5500'
];

function read(name) {
  const v = process.env[name];
  return v && String(v).trim() ? String(v).trim() : '';
}

// The website's own address is always allowed, so a missing or old ALLOWED_ORIGINS
// value can never lock the real site out of the API.
const SITE_ORIGINS = ['https://astranova2k27.com', 'https://www.astranova2k27.com'];

function allowedOrigins() {
  const list = read('ALLOWED_ORIGINS');
  const extra = list
    ? list.split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean)
        .map(s => (/^https?:\/\//i.test(s) ? s : 'https://' + s)) // typed without https:// still works
    : DEFAULT_ORIGINS;
  return [...new Set(SITE_ORIGINS.concat(extra))];
}

const trimSlash = s => s.replace(/\/+$/, '');

// Public values (already in frontend/public/js/config.js); env can override them.
const DEFAULT_SUPABASE_URL = 'https://nasvvqpfdhkjzovettlv.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_y04IyRa4G5uK9K2YIdtqKg_b0X2knnD';

module.exports = {
  port: () => Number(read('PORT')) || 4000,
  allowedOrigins,

  // Shared with the Google Sheet's Apps Script (Script Properties → SITE_SECRET). Never in code or chat.
  formSecret: () => read('FORM_SECRET'),

  databaseUrl: () => read('DATABASE_URL'),
  databaseSsl: () => /^(1|true|yes)$/i.test(read('DATABASE_SSL')),

  supabaseUrl: () => trimSlash(read('SUPABASE_URL') || DEFAULT_SUPABASE_URL),
  supabaseKey: () => read('SUPABASE_PUBLISHABLE_KEY') || DEFAULT_SUPABASE_KEY,

  adminEmails: () => {
    const list = read('ADMIN_EMAILS').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    // stress test (test environment only): the k6 admin user
    if (require('../services/stress.service').on()) list.push(require('../services/stress.service').ADMIN_EMAIL);
    return list;
  },
  // database connections per service (Railway Postgres allows about 100 in all)
  dbPoolMax: () => Math.min(50, Math.max(2, Number(read('DB_POOL_MAX')) || 20))
};
