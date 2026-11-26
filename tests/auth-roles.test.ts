import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

test('employee reads but cannot record checks; revoked role loses access on next request', async t => {
  let role = 'employee';
  const auth = http.createServer((req,res) => {
    if (req.url !== '/user') return res.writeHead(404).end();
    res.setHeader('Content-Type','application/json').end(JSON.stringify({ id:'4c6a2704-c91b-42be-8196-180a8a9cec3a', email:'employee@example.edu', app_metadata:{campusasset_role:role} }));
  }).listen(0,'127.0.0.1');
  await once(auth,'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env,{ SUPABASE_URL:`http://127.0.0.1:${(auth.address() as {port:number}).port}`, SUPABASE_AUTH_BASE_PATH:'/', SUPABASE_PUBLISHABLE_KEY:'test', ALLOW_LOCAL_AUTH_HTTP:'1', LOCAL_WEB_ORIGIN:'http://localhost:8080', PUBLIC_APP_ORIGIN:'https://assets.example.edu' });
  const pool = { query: async () => ({ rows:[] }) } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const cookie = '__Host-campusasset-access=fixture';
  const read = (path: string) => fetch(base+path,{headers:{Cookie:cookie}});
  assert.equal((await read('/api/assets')).status,200);
  assert.equal((await read('/api/admin/users')).status,403);
  assert.equal((await fetch(base+'/api/assets/PC-405-01/check',{method:'POST',headers:{Cookie:cookie,Origin:'http://localhost:8080','X-CampusAsset-Request':'1','Content-Type':'application/json'},body:'{}'})).status,403);
  role = 'specialist';
  assert.equal((await read('/api/assets')).status,200);
  assert.equal((await read('/api/admin/users')).status,403);
  role = 'revoked';
  assert.equal((await read('/api/assets')).status,401);
});
