import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

const me = '4c6a2704-c91b-42be-8196-180a8a9cec3a';
const otherAdmin = '5d7b3815-d02c-43cf-9207-291b9bad4d4b';
const specialist = '6e8c4926-e13d-44d0-a318-3a2cacbe5e5c';

test('admins can delete accounts, but not themselves or the last administrator', async t => {
  let callerRole = 'admin';
  let users: Array<{ id: string; email: string; app_metadata: Record<string, unknown> }> = [
    { id: me, email: 'me@example.edu', app_metadata: { campusasset_role: 'admin', campusasset_name: 'Me' } },
    { id: otherAdmin, email: 'second@example.edu', app_metadata: { campusasset_role: 'admin', campusasset_name: 'Second' } },
    { id: specialist, email: 'spec@example.edu', app_metadata: { campusasset_role: 'specialist', campusasset_name: 'Spec' } }
  ];
  const deleted: string[] = [];
  const auth = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname === '/user') return res.end(JSON.stringify({ id: me, email: 'me@example.edu', app_metadata: { campusasset_role: callerRole, campusasset_name: 'Me' } }));
    if (url.pathname === '/admin/users') return res.end(JSON.stringify({ users }));
    const one = /^\/admin\/users\/([0-9a-f-]{36})$/.exec(url.pathname);
    const found = one && users.find(user => user.id === one[1]);
    if (!found) return res.writeHead(404).end('{}');
    if (req.method === 'DELETE') { deleted.push(found.id); users = users.filter(user => user.id !== found.id); return res.end('{}'); }
    res.end(JSON.stringify(found));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${(auth.address() as { port: number }).port}`, SUPABASE_AUTH_BASE_PATH: '/', SUPABASE_PUBLISHABLE_KEY: 'test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-fixture', ALLOW_LOCAL_AUTH_HTTP: '1', LOCAL_WEB_ORIGIN: 'http://localhost:8080', PUBLIC_APP_ORIGIN: 'https://assets.example.edu'
  });
  const audits: Array<{ action: string; details: Record<string, unknown> }> = [];
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith('insert into campusasset.audit_events')) audits.push({ action: String(params[2]), details: JSON.parse(String(params[4])) as Record<string, unknown> });
    return { rows: [], rowCount: 1 };
  };
  const pool = { connect: async () => ({ query, release: () => {} }), query } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const remove = (id: string) => fetch(`${base}/api/admin/users/${id}`, { method: 'DELETE', headers: { Cookie: '__Host-campusasset-access=fixture', Origin: 'http://localhost:8080', 'X-CampusAsset-Request': '1' } });

  callerRole = 'specialist';
  assert.equal((await remove(specialist)).status, 403, 'only admins can delete accounts');
  assert.deepEqual(deleted, []);

  callerRole = 'admin';
  assert.equal((await remove(me)).status, 409, 'an admin cannot delete their own account');
  assert.equal((await remove('11111111-1111-4111-8111-111111111111')).status, 404, 'unknown account');
  assert.deepEqual(deleted, []);

  assert.equal((await remove(specialist)).status, 200);
  assert.deepEqual(deleted, [specialist]);
  const entry = audits.at(-1);
  assert.equal(entry?.action, 'account.delete');
  assert.equal(entry?.details.email, 'spec@example.edu', 'the audit trail keeps who was deleted');
  assert.equal('password' in (entry?.details ?? {}), false);

  // Қалған бір ғана белсенді әкімшіні өшіруге болмайды (мысалы, шақырушының ролі тізімде алынып тасталған болса).
  users[0]!.app_metadata.campusasset_role = 'revoked';
  assert.equal((await remove(otherAdmin)).status, 409, 'the last administrator cannot be removed');
  assert.deepEqual(deleted, [specialist]);
  users[0]!.app_metadata.campusasset_role = 'admin';
  assert.equal((await remove(otherAdmin)).status, 200, 'another administrator can be removed while one remains');
  assert.deepEqual(deleted, [specialist, otherAdmin]);
});
