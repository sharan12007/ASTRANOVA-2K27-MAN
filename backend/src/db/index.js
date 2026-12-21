/* ==================================================================
   PostgreSQL (Railway). Connection string comes from DATABASE_URL.
   ensureSchema() runs schema.sql once per process (safe to repeat),
   so the tables are created automatically on first start.
   ================================================================== */
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { HttpError } = require('../utils/errors');
const { runMigrations } = require('./migrations');

const SCHEMA_LOCK_ID = 27270108; // any fixed number: stops two servers creating tables at once

let pool = null;
let schemaPromise = null;

// The same connection settings for the pool and for the one listening connection (live updates).
function connectionOptions() {
  return {
    connectionString: env.databaseUrl(),
    ssl: env.databaseSsl() ? { rejectUnauthorized: false } : undefined
  };
}

function getPool() {
  if (!env.databaseUrl()) {
    console.error('[db] missing environment variable: DATABASE_URL');
    throw new HttpError(500, 'the server is not ready yet, please try again later');
  }
  if (!pool) {
    let Pool;
    try {
      ({ Pool } = require('pg'));
    } catch (err) {
      console.error('[db] "pg" package failed to load. Run "npm install" in the backend folder:', err.message);
      throw new HttpError(500, 'the server is not ready yet, please try again later');
    }
    pool = new Pool({
      ...connectionOptions(),
      // reads of one page run side by side, so more than 5 connections; DATABASE_POOL_MAX can change it
      max: Math.min(Math.max(Number(process.env.DATABASE_POOL_MAX) || 15, 2), 50),
      idleTimeoutMillis: 60000,      // keep warm connections between requests (no new TLS handshake each time)
      keepAlive: true,
      connectionTimeoutMillis: 10000
    });
    pool.on('error', err => console.error('[db] idle connection error:', err.message));
  }
  return pool;
}

function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      const client = await getPool().connect();
      try {
        await client.query('select pg_advisory_lock($1)', [SCHEMA_LOCK_ID]);
        await client.query(sql);
        await runMigrations(client);
      } finally {
        try { await client.query('select pg_advisory_unlock($1)', [SCHEMA_LOCK_ID]); } catch (e) { /* connection gone */ }
        client.release();
      }
      console.log('[db] tables ready');
    })().catch(err => {
      schemaPromise = null; // try again on the next request
      console.error('[db] could not create tables:', err.message);
      throw err instanceof HttpError ? err : new HttpError(503, 'database unavailable, please try again');
    });
  }
  return schemaPromise;
}

async function query(text, params) {
  await ensureSchema();
  try {
    return await getPool().query(text, params);
  } catch (err) {
    console.error('[db] query failed:', err.code || '', err.message);
    throw new HttpError(503, 'database unavailable, please try again');
  }
}

// Runs fn(client) inside BEGIN … COMMIT; rolls back on any error.
async function tx(fn) {
  await ensureSchema();
  let client;
  try {
    client = await getPool().connect();
  } catch (err) {
    console.error('[db] connect failed:', err.message);
    throw new HttpError(503, 'database unavailable, please try again');
  }
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (e) { /* ignore */ }
    if (err instanceof HttpError) throw err;
    console.error('[db] transaction failed:', err.code || '', err.message);
    throw new HttpError(503, 'database unavailable, please try again');
  } finally {
    client.release();
  }
}

module.exports = { ensureSchema, query, tx, connectionOptions };
