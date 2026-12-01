import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

test('TypeScript API denies guests and specialist mutations, including revoked roles', async t => {
  let teacherRole: string | undefined = 'specialist';
  const auth = http.createServer((req, res) => {
    if (req.url !== '/auth/v1/user') return res.writeHead(404).end();
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({id:'4c6a2704-c91b-42be-8196-180a8a9cec3a',email:'teacher@example.edu',app_metadata:{campusasset_role:teacherRole},user_metadata:{campusasset_role:'admin'}}));
  }).listen(0,'127.0.0.1');
  await once(auth,'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, { SUPABASE_URL:`http://127.0.0.1:${(auth.address() as {port:number}).port}`, SUPABASE_PUBLISHABLE_KEY:'test', ALLOW_LOCAL_AUTH_HTTP:'1', PUBLIC_APP_ORIGIN:'https://assets.example.edu', LOCAL_WEB_ORIGIN:'http://127.0.0.1:8080', SECURE_COOKIES:'0' });
  const api = http.createServer(makeHandler({query: async () => ({rows:[]})} as unknown as pg.Pool)).listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(() => new Promise<void>(resolve => api.close(() => resolve())));
  const root = `http://127.0.0.1:${(api.address() as {port:number}).port}`;
  const request = (path:string, options:RequestInit = {}) => fetch(root+path,options);
  for (const origin of ['http://127.0.0.1:8080','http://localhost:8080']) {
    assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:origin,'X-CampusAsset-Request':'1'}})).status,200,origin);
  }
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:'https://evil.example','X-CampusAsset-Request':'1'}})).status,403);
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:'http://localhost:8080','Sec-Fetch-Site':'cross-site','X-CampusAsset-Request':'1'}})).status,403);
  process.env.LOCAL_WEB_ORIGIN = 'https://pilot.example.edu';
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:'http://localhost:8080','X-CampusAsset-Request':'1'}})).status,403);
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:'https://pilot.example.edu','X-CampusAsset-Request':'1'}})).status,200);
  process.env.LOCAL_WEB_ORIGIN = 'http://127.0.0.1:8080';
  for (const path of ['/api/assets','/api/checks','/api/plans','/api/assets/PC-001','/api/assets/PC-001/qr.png','/api/assets/PC-001/qr.svg','/api/export.csv']) {
    const response = await request(path);
    assert.equal(response.status,401,path);
    assert.match(response.headers.get('cache-control') || '',/no-store/);
  }
  const cookie = '__Host-campusasset-access=access-teacher';
  assert.equal((await request('/api/assets',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example','X-CampusAsset-Request':'1'}})).status,403);
  for (const [path,method] of [['/api/assets','POST'],['/api/assets/PC-001','PUT'],['/api/assets/PC-001','DELETE']]) {
    assert.equal((await request(path,{method,headers:{Cookie:cookie,Origin:'http://127.0.0.1:8080','X-CampusAsset-Request':'1'}})).status,403);
  }
  assert.equal((await request('/api/export.csv',{headers:{Cookie:cookie}})).status,403);
  assert.deepEqual(await (await request('/api/plans',{headers:{Cookie:cookie}})).json(),{plans:[]});
  for (const [path,method] of [['/api/plans','POST'],['/api/plans/550e8400-e29b-41d4-a716-446655440000','PATCH'],['/api/plans/550e8400-e29b-41d4-a716-446655440000','DELETE']]) {
    assert.equal((await request(path,{method,headers:{Cookie:cookie,Origin:'http://127.0.0.1:8080','X-CampusAsset-Request':'1'}})).status,403);
  }
  teacherRole = undefined;
  assert.equal((await request('/api/assets/PC-001',{headers:{Cookie:cookie}})).status,401);
});
