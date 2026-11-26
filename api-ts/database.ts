import { readFileSync } from 'node:fs';
import pg from 'pg';

export function createPool(connectionString = process.env.DATABASE_URL): pg.Pool {
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid DATABASE_URL protocol.');
  const local = ['localhost', '127.0.0.1', '::1', 'db'].includes(url.hostname);
  const plain = local && process.env.DATABASE_LOCAL_NO_TLS === '1' && (url.hostname === 'db' || process.env.NODE_ENV !== 'production');
  for (const option of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(option);
  const ca = process.env.DATABASE_CA_FILE ? readFileSync(process.env.DATABASE_CA_FILE, 'utf8') : process.env.DATABASE_CA_CERT?.replaceAll('\\n', '\n');
  const pool = new pg.Pool({ connectionString: url.href, ssl: plain ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) }, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000, query_timeout: 10000 });
  pool.on('error', error => console.error('PostgreSQL connection error:', error.name));
  return pool;
}
