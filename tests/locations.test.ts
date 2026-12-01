import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

test('only admins change buildings, floors and rooms; rules keep the structure consistent', async t => {
  let role = 'admin';
  const auth = http.createServer((req, res) => {
    if (req.url !== '/user') return res.writeHead(404).end();
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify({
      id: '4c6a2704-c91b-42be-8196-180a8a9cec3a', email: 'admin@example.edu',
      app_metadata: { campusasset_role: role, campusasset_name: 'Admin' }
    }));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${(auth.address() as { port: number }).port}`,
    SUPABASE_AUTH_BASE_PATH: '/', SUPABASE_PUBLISHABLE_KEY: 'test', ALLOW_LOCAL_AUTH_HTTP: '1',
    LOCAL_WEB_ORIGIN: 'http://localhost:8080', PUBLIC_APP_ORIGIN: 'https://assets.example.edu'
  });
  const building = '7b3f7b0a-1f1e-4b1d-8f64-5a0f6c2b9a11';
  const floor = '2d4cf1b9-6a3e-4f52-9b0e-0c1d2e3f4a55';
  const room = '9e1c2b7d-3a4f-4c6b-8d2e-1a2b3c4d5e66';
  const statements: string[] = [];
  const audits: Array<{ action: string; details: Record<string, unknown> }> = [];
  let roomAssets = 3;
  let duplicateNext = false;
  const query = async (sql: string, params: unknown[] = []) => {
    statements.push(sql);
    if (sql.startsWith('insert into campusasset.audit_events')) { audits.push({ action: String(params[2]), details: JSON.parse(String(params[4])) as Record<string, unknown> }); return { rows: [], rowCount: 1 }; }
    if (sql.startsWith('insert into campusasset.floors') && duplicateNext) { duplicateNext = false; throw Object.assign(new Error('duplicate'), { code: '23505' }); }
    if (sql.startsWith('select id from campusasset.buildings where id=$1')) return { rows: [{ id: params[0] }], rowCount: 1 };
    if (sql.startsWith('select id from campusasset.floors where id=$1 and building_id=$2')) return params[0] === floor && params[1] === building ? { rows: [{ id: floor }], rowCount: 1 } : { rows: [], rowCount: 0 };
    if (sql.startsWith('select id from campusasset.rooms where id=$1')) return { rows: [{ id: room }], rowCount: 1 };
    if (sql.startsWith('select count(*)::int as n from campusasset.computers where room_id=$1')) return { rows: [{ n: roomAssets }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  };
  const pool = { connect: async () => ({ query, release: () => {} }), query } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const call = (method: string, path: string, body?: object) => fetch(base + '/api/locations' + path, {
    method, headers: { Cookie: '__Host-campusasset-access=fixture', Origin: 'http://localhost:8080', 'X-CampusAsset-Request': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });

  role = 'specialist';
  assert.equal((await call('POST', '/buildings', { name: 'Main' })).status, 403);
  assert.equal((await call('DELETE', `/rooms/${room}`)).status, 403);
  assert.equal((await call('GET', '')).status, 200, 'any signed-in role can read the structure');

  role = 'admin';
  assert.equal((await call('POST', '/buildings', { name: '   ' })).status, 400, 'building name is required');
  assert.equal((await call('POST', '/floors', { buildingId: building, level: 101 })).status, 400, 'floor level is limited');
  assert.equal((await call('POST', '/floors', { buildingId: building, level: 1.5 })).status, 400, 'floor level is an integer');
  assert.equal((await call('POST', '/rooms', { buildingId: 'not-a-uuid', number: '405' })).status, 400);
  assert.equal((await call('PATCH', `/rooms/${room}`, { buildingId: building })).status, 400, 'a room cannot move between buildings');

  const created = await call('POST', '/buildings', { name: 'Main building', address: 'Shymkent' });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).location.name, 'Main building');
  assert.equal(audits.at(-1)?.action, 'location.create');

  const level = await call('POST', '/floors', { buildingId: building, level: '3', title: 'Third' });
  assert.equal(level.status, 201);
  assert.equal((await level.json()).location.level, 3, 'numeric strings from forms are accepted');

  duplicateNext = true;
  assert.equal((await call('POST', '/floors', { buildingId: building, level: 3 })).status, 409, 'same floor twice is a conflict');

  assert.equal((await call('POST', '/rooms', { buildingId: building, floorId: '11111111-1111-4111-8111-111111111111', number: '405' })).status, 400, 'floor must belong to the building');
  assert.equal((await call('POST', '/rooms', { buildingId: building, floorId: floor, number: '405' })).status, 201);

  assert.equal((await call('DELETE', `/rooms/${room}`)).status, 409, 'room with equipment cannot be deleted');
  roomAssets = 0;
  assert.equal((await call('DELETE', `/rooms/${room}`)).status, 200);
  assert.ok(statements.some(sql => sql.startsWith('update campusasset.rooms set deleted_at=now()')), 'deletion is soft');
  assert.equal(audits.at(-1)?.action, 'location.delete');
});

test('equipment keeps text columns in sync with the chosen room', async t => {
  const auth = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify({ id: '4c6a2704-c91b-42be-8196-180a8a9cec3a', email: 'admin@example.edu', app_metadata: { campusasset_role: 'admin', campusasset_name: 'Admin' } }));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${(auth.address() as { port: number }).port}`, SUPABASE_AUTH_BASE_PATH: '/', SUPABASE_PUBLISHABLE_KEY: 'test',
    ALLOW_LOCAL_AUTH_HTTP: '1', LOCAL_WEB_ORIGIN: 'http://localhost:8080', PUBLIC_APP_ORIGIN: 'https://assets.example.edu'
  });
  const room = '9e1c2b7d-3a4f-4c6b-8d2e-1a2b3c4d5e66';
  let inserted: unknown[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('from campusasset.rooms r') && sql.includes('join campusasset.buildings b')) return { rows: [{ number: '405', building: 'Main building' }], rowCount: 1 };
    if (sql.startsWith('insert into campusasset.computers')) { inserted = params; return { rows: [], rowCount: 1 }; }
    if (sql.startsWith('select c.id')) return { rows: [{ id: 'PC-405-99', name: 'Test', room: '405', building: 'Main building', roomId: room, floor: 4 }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  };
  const pool = { connect: async () => ({ query, release: () => {} }), query } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const headers = { Cookie: '__Host-campusasset-access=fixture', Origin: 'http://localhost:8080', 'X-CampusAsset-Request': '1', 'Content-Type': 'application/json' };
  const response = await fetch(base + '/api/assets', { method: 'POST', headers, body: JSON.stringify({ id: 'pc-405-99', name: 'Test', roomId: room, room: 'ignored', building: 'ignored' }) });
  assert.equal(response.status, 201);
  assert.equal(inserted[2], '405', 'room text comes from the room record, not from the request');
  assert.equal(inserted[3], 'Main building', 'building text comes from the building record');
  assert.equal(inserted[7], room);
  assert.equal((await fetch(base + '/api/assets', { method: 'POST', headers, body: JSON.stringify({ id: 'pc-405-98', name: 'Test', roomId: 'oops' }) })).status, 400);
});
