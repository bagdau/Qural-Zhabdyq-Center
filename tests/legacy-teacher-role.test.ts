import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

test('accounts created with the removed teacher role keep working as specialists', async t => {
  const auth = http.createServer((req, res) => {
    if (req.url !== '/user') return res.writeHead(404).end();
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify({ id: '4c6a2704-c91b-42be-8196-180a8a9cec3a', email: 'old@example.edu', app_metadata: { campusasset_role: 'teacher', campusasset_name: 'Old account' } }));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${(auth.address() as { port: number }).port}`, SUPABASE_AUTH_BASE_PATH: '/', SUPABASE_PUBLISHABLE_KEY: 'test',
    ALLOW_LOCAL_AUTH_HTTP: '1', LOCAL_WEB_ORIGIN: 'http://localhost:8080', PUBLIC_APP_ORIGIN: 'https://assets.example.edu'
  });
  const pool = { query: async () => ({ rows: [], rowCount: 0 }) } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const headers = { Cookie: '__Host-campusasset-access=fixture' };
  const session = await fetch(base + '/api/auth/session', { headers });
  assert.equal(session.status, 200, 'the old account is not locked out');
  assert.equal((await session.json()).user.role, 'specialist', 'it is reported as a specialist');
  assert.equal((await fetch(base + '/api/assets', { headers })).status, 200);
  assert.equal((await fetch(base + '/api/admin/users', { headers })).status, 403, 'and has no administrator rights');
});
