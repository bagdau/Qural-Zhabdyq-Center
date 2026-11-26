'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { publicOrigin, makeAuth } = require('../lib/auth');
const { csvEscape } = require('../lib/http');
const { createPool } = require('../lib/database');
const { importLegacy } = require('../scripts/import-legacy');

test('QR uses an HTTPS domain and CSV neutralizes spreadsheet formulas', () => {
  assert.equal(publicOrigin('https://assets.example.edu/'), 'https://assets.example.edu');
  for (const value of ['http://assets.example.edu', 'https://127.0.0.1', 'https://localhost', 'https://server.local',
    'https://[::1]', 'https://assets.example.edu/file', 'https://a:b@assets.example.edu', 'https://assets.example.edu:8000']) {
    assert.throws(() => publicOrigin(value));
  }
  assert.equal(csvEscape('  =SUM(A1)'), '"\'  =SUM(A1)"');
});

test('Production session cookies are Secure, HttpOnly and scoped', async () => {
  const auth = makeAuth({ VERCEL: '1' });
  const headers = {};
  await auth.signOut({ headers: {} }, { setHeader: (key, value) => { headers[key] = value; } });
  assert.deepEqual(headers['Set-Cookie'], [
    '__Host-campusasset-access=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure',
    '__Secure-campusasset-refresh=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax; Secure'
  ]);
});

const ownerUrl = process.env.CAMPUSASSET_TEST_OWNER_URL;
const runtimeUrl = process.env.CAMPUSASSET_TEST_DATABASE_URL;

async function listen(t, handler) {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('PostgreSQL migration, legacy import, authorization and Vercel API routes', {
  skip: !(ownerUrl && runtimeUrl)
}, async t => {
  for (const value of [ownerUrl, runtimeUrl]) assert.equal(new URL(value).hostname, '127.0.0.1');
  const users = Object.fromEntries(['admin', 'teacher', 'guest'].map(role => [role, {
    id: randomUUID(), email: role + '@example.edu',
    app_metadata: { campusasset_role: role === 'guest' ? undefined : role, campusasset_name: role + ' Name' },
    user_metadata: { campusasset_role: 'admin' }
  }]));
  const authOrigin = await listen(t, async (req, res) => {
    const reply = (code, body) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (req.url === '/auth/v1/user') {
      const role = req.headers.authorization?.slice('Bearer access-'.length);
      return users[role] ? reply(200, users[role]) : reply(401, {});
    }
    if (req.url === '/auth/v1/logout?scope=local') return res.writeHead(204).end();
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const input = JSON.parse(Buffer.concat(chunks).toString());
    const role = req.url.endsWith('grant_type=password') && input.password === 'fixture-password'
      ? input.email.split('@')[0] : input.refresh_token?.replace('refresh-', '');
    if (!users[role]) return reply(400, {});
    return reply(200, { user: users[role], access_token: 'access-' + role, refresh_token: 'refresh-' + role, expires_in: 60 });
  });
  Object.assign(process.env, {
    NODE_ENV: 'development',
    SUPABASE_URL: authOrigin,
    SUPABASE_PUBLISHABLE_KEY: 'local-test',
    DATABASE_URL: runtimeUrl,
    DATABASE_LOCAL_NO_TLS: '1',
    PUBLIC_APP_ORIGIN: 'https://assets.example.edu'
  });
  const owner = createPool(ownerUrl);
  t.after(() => owner.end());
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const asset = { id: 'PC-' + suffix, name: 'Computer', room: '101', systemSerial: 'PRIVATE-' + suffix };
  const deleted = 'OLD-' + suffix;
  const stamp = '2026-03-01T10:00:00.000Z';
  const rows = {
    assets: [{ ...asset, createdAt: stamp, updatedAt: stamp }],
    checks: [{ id: 'LEGACY-' + suffix, assetId: deleted, inspector: 'Original inspector',
      result: 'Сәйкес', note: 'Original note', checkedAt: stamp }]
  };
  assert.deepEqual(await importLegacy(owner, rows), { assetsImported: 1, assetsSkipped: 0, checksImported: 1, checksSkipped: 0 });
  assert.deepEqual(await importLegacy(owner, rows), { assetsImported: 0, assetsSkipped: 1, checksImported: 0, checksSkipped: 1 });
  t.after(async () => {
    const cleanup = createPool(ownerUrl);
    try {
      await cleanup.query('delete from campusasset.inspections where computer_id in ($1,$2)', [asset.id, deleted]);
      await cleanup.query('delete from campusasset.computers where id in ($1,$2)', [asset.id, deleted]);
    } finally { await cleanup.end(); }
  });
  for (const role of ['anon', 'authenticated', 'service_role']) {
    const client = await owner.connect();
    try {
      await client.query('set role ' + role);
      await assert.rejects(client.query('select serial_number from campusasset.components'), { code: '42501' });
    } finally {
      await client.query('reset role');
      client.release();
    }
  }

  const dispatch = require('../api/dispatch');
  const origin = await listen(t, (req, res) => {
    // Model the Vercel rewrite and the runtime's parsed JSON body helper.
    const incoming = new URL(req.url, 'http://local.invalid');
    if (req.headers['content-type'] === 'application/json') {
      let body = '';
      req.setEncoding('utf8').on('data', chunk => { body += chunk; });
      req.on('end', () => {
        Object.defineProperty(req, 'body', { get: () => JSON.parse(body) });
        invoke();
      });
    } else invoke();
    function invoke() {
      req.url = '/api/dispatch?__campusasset_route=' + encodeURIComponent(incoming.pathname.slice(5));
      void dispatch(req, res);
    }
  });
  const call = (path, { method = 'GET', cookie, body, csrf = true, requestOrigin } = {}) => fetch(origin + '/api/' + path, {
    method,
    headers: {
      ...(cookie && { Cookie: cookie }),
      ...(method !== 'GET' && csrf && { 'X-CampusAsset-Request': '1' }),
      ...(requestOrigin && { Origin: requestOrigin }),
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body && JSON.stringify(body)
  });
  for (const path of ['assets', 'checks', 'export.csv', 'qr-origins', 'assets/' + asset.id,
    'assets/' + asset.id + '/qr.svg', 'assets/' + asset.id + '/qr.png']) {
    const response = await call(path);
    assert.equal(response.status, 401, path);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.doesNotMatch(await response.text(), /PRIVATE-/);
  }
  async function login(role, expected = 200) {
    const response = await call('auth/login', { method: 'POST', body: { email: users[role].email, password: 'fixture-password' } });
    assert.equal(response.status, expected);
    const payload = await response.json();
    assert.equal('access_token' in payload, false);
    if (expected === 200) assert.equal(payload.user.role, role);
    return response.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ');
  }
  assert.equal(await login('guest', 403), '');
  const teacher = await login('teacher');
  const admin = await login('admin');
  assert.equal((await call('assets', { method: 'POST', cookie: admin, body: asset, csrf: false })).status, 403);
  assert.equal((await call('assets', { method: 'POST', cookie: admin, body: asset, requestOrigin: 'https://evil.example' })).status, 403);
  assert.equal((await call('assets', { method: 'POST', cookie: teacher, body: asset })).status, 403);
  assert.equal((await call('assets/' + asset.id, { method: 'PUT', cookie: teacher, body: asset })).status, 403);
  assert.equal((await call('assets/' + asset.id, { method: 'DELETE', cookie: teacher })).status, 403);
  assert.equal((await call('export.csv', { cookie: teacher })).status, 403);
  const passport = await (await call('assets/' + asset.id, { cookie: teacher })).json();
  assert.equal(passport.asset.systemSerial, asset.systemSerial);
  assert.equal(passport.asset.createdAt, stamp);
  assert.equal((await call('assets/' + deleted, { cookie: teacher })).status, 404);
  const journal = await (await call('checks', { cookie: teacher })).json();
  assert.equal(journal.checks.find(check => check.assetId === deleted).note, 'Original note');

  const checkBody = { result: 'Сәйкес', inspector: 'Forged name', note: 'Complete', submissionId: randomUUID() };
  const result = await call('assets/' + asset.id + '/check', { method: 'POST', cookie: teacher, body: checkBody });
  assert.equal(result.status, 201);
  const { check } = await result.json();
  assert.equal(check.inspector, 'teacher Name');
  const saved = await owner.query('select inspector_id from campusasset.inspections where id=$1', [check.id]);
  assert.equal(saved.rows[0].inspector_id, users.teacher.id);
  const repeated = await call('assets/' + asset.id + '/check', { method: 'POST', cookie: teacher, body: checkBody });
  assert.equal((await repeated.json()).check.id, check.id);
  assert.equal((await owner.query('select count(*)::int as count from campusasset.inspections where submission_id=$1', [checkBody.submissionId])).rows[0].count, 1);

  const { origins } = await (await call('qr-origins', { cookie: teacher })).json();
  assert.deepEqual(origins, ['https://assets.example.edu']);
  const png = await call('assets/' + asset.id + '/qr.png', { cookie: teacher });
  assert.equal(Buffer.from(await png.arrayBuffer()).subarray(1, 4).toString(), 'PNG');
  assert.match(await (await call('assets/' + asset.id + '/qr.svg', { cookie: teacher })).text(), /^<svg/);
  assert.match(await (await call('export.csv', { cookie: admin })).text(), new RegExp(asset.systemSerial));

  const assetRoute = 'assets/' + asset.id;
  assert.equal((await call(assetRoute, { method: 'PUT', cookie: admin, body: { ...asset, room: '102' } })).status, 200);
  assert.equal((await call(assetRoute, { method: 'DELETE', cookie: admin })).status, 200);
  assert.equal((await call(assetRoute, { cookie: admin })).status, 404);
  assert.equal((await call('assets', { method: 'POST', cookie: admin, body: asset })).status, 201);
  assert.equal((await (await call(assetRoute, { cookie: admin })).json()).checks.length, 1);
  assert.equal((await call('assets', { method: 'POST', cookie: admin, body: asset })).status, 400);
  assert.equal((await call('auth/refresh', { method: 'POST', cookie: teacher })).status, 200);
  users.teacher.app_metadata.campusasset_role = undefined;
  assert.equal((await call(assetRoute, { cookie: teacher })).status, 401);
  assert.equal((await call('auth/refresh', { method: 'POST', cookie: teacher })).status, 403);
  const logout = await call('auth/logout', { method: 'POST', cookie: admin });
  assert.equal(logout.status, 200);
  assert.ok(logout.headers.getSetCookie().every(cookie => cookie.includes('Max-Age=0')));
});
