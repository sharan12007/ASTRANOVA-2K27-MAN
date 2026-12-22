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
const cache = require('../services/cache');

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
      await cache.bump(['*']); // migrations may have changed data: drop every cached answer once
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
  const wrote = cache.noteQuery(text); // tables a write touches (and what a cached read reads)
  let res;
  try {
    res = await getPool().query(text, params);
  } catch (err) {
    console.error('[db] query failed:', err.code || '', err.message);
    throw new HttpError(503, 'database unavailable, please try again');
  }
  if (wrote.size) await cache.bump(wrote); // committed: cached answers that read these tables are now old
  return res;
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
  cache.noteTx(); // a read that opens a transaction is never cached
  // every table the transaction writes; their cached answers are dropped once it commits
  const wrote = new Set();
  const query = client.query;
  client.query = function (text, ...rest) {
    cache.writesOf(text).forEach(t => wrote.add(t));
    return query.call(this, text, ...rest);
  };
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    if (wrote.size) await cache.bump(wrote);
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (e) { /* ignore */ }
    if (err instanceof HttpError) throw err;
    console.error('[db] transaction failed:', err.code || '', err.message);
    throw new HttpError(503, 'database unavailable, please try again');
  } finally {
    delete client.query; // back to the pool's own method
    client.release();
  }
}

// Inside a transaction: only one at a time may go on with the same name (e.g. one UTR); released at COMMIT/ROLLBACK.
const lockName = (c, name) => c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [name]);

module.exports = { ensureSchema, query, tx, lockName, connectionOptions };
