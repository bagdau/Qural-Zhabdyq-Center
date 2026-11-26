'use strict';

const { readFileSync } = require('node:fs');
const { Pool } = require('pg');

function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const url = new URL(connectionString);
  if (![ 'postgres:', 'postgresql:' ].includes(url.protocol)) throw new Error('Invalid DATABASE_URL protocol.');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const useLocalPlaintext = local && !process.env.VERCEL && process.env.NODE_ENV !== 'production' && process.env.DATABASE_LOCAL_NO_TLS === '1';
  for (const option of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(option);
  const ca = process.env.DATABASE_CA_FILE ? readFileSync(process.env.DATABASE_CA_FILE, 'utf8')
    : process.env.DATABASE_CA_CERT?.replaceAll('\\n', '\n');
  const pool = new Pool({
    connectionString: url.href,
    ssl: useLocalPlaintext ? false : { rejectUnauthorized: true, ...(ca && { ca }) },
    max: 1,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    query_timeout: 10000,
    allowExitOnIdle: true
  });
  pool.on('error', error => console.error('PostgreSQL connection error:', error.code || error.name));
  return pool;
}

module.exports = { createPool };
