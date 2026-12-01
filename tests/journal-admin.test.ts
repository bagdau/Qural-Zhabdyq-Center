import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeHandler } from '../api-ts/http.ts';

test('admin can correct and soft-delete a check while specialists cannot', async t => {
  let role = 'admin';
  const auth = http.createServer((req, res) => {
    if (req.url !== '/user') return res.writeHead(404).end();
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify({
      id:'4c6a2704-c91b-42be-8196-180a8a9cec3a', email:'admin@example.edu',
      app_metadata:{campusasset_role:role, campusasset_name:'Admin'}
    }));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  t.after(() => new Promise<void>(resolve => auth.close(() => resolve())));
  Object.assign(process.env, {
    SUPABASE_URL:`http://127.0.0.1:${(auth.address() as {port:number}).port}`,
    SUPABASE_AUTH_BASE_PATH:'/', SUPABASE_PUBLISHABLE_KEY:'test', ALLOW_LOCAL_AUTH_HTTP:'1',
    LOCAL_WEB_ORIGIN:'http://localhost:8080', PUBLIC_APP_ORIGIN:'https://assets.example.edu'
  });
  let deleted = false;
  let check = { id:'CHK-123', assetId:'PC-001', inspector:'Original teacher', result:'Сәйкес', note:'Before', checkedAt:'2026-11-25T10:00:00.000Z' };
  const statements: string[] = [];
  const auditDetails: Array<{action:string; details: Record<string,unknown>}> = [];
  const query = async (sql: string, params: unknown[] = []) => {
    statements.push(sql);
    if (/^select .* from campusasset\.inspections where id=\$1 and deleted_at is null for update/.test(sql)) return { rows:deleted ? [] : [{...check}], rowCount:deleted ? 0 : 1 };
    if (sql.startsWith('select id from campusasset.computers')) return { rows:[{id:params[0]}], rowCount:1 };
    if (sql.startsWith('update campusasset.inspections set computer_id=')) {
      check = { ...check, assetId:String(params[1]), result:String(params[2]), note:String(params[3]), checkedAt:String(params[4]) };
      return { rows:[{...check}], rowCount:1 };
    }
    if (sql.startsWith('update campusasset.inspections set deleted_at=')) { deleted = true; return {rows:[],rowCount:1}; }
    if (sql.startsWith('insert into campusasset.audit_events')) {
      auditDetails.push({action:String(params[2]), details:JSON.parse(String(params[4])) as Record<string,unknown>});
      return {rows:[],rowCount:1};
    }
    if (sql.startsWith('select id,computer_id as "assetId"')) return {rows:deleted ? [] : [{...check}],rowCount:deleted ? 0 : 1};
    return {rows:[],rowCount:0};
  };
  const pool = { connect:async () => ({query,release:() => {}}), query } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const mutate = (method:string, body?:object) => fetch(base+'/api/checks/CHK-123', {
    method, headers:{ Cookie:'__Host-campusasset-access=fixture', Origin:'http://localhost:8080', 'X-CampusAsset-Request':'1', ...(body ? {'Content-Type':'application/json'} : {}) },
    body:body ? JSON.stringify(body) : undefined
  });
  assert.equal((await mutate('PATCH',{result:'Сәйкес',inspector:'Forged'})).status,400);
  const corrected = await mutate('PATCH',{assetId:'PC-002',result:'Ақау анықталды',note:'Corrected',checkedAt:'2026-11-26T11:00:00Z'});
  assert.equal(corrected.status,200);
  assert.deepEqual((await corrected.json()).check,{...check});
  assert.equal(check.inspector,'Original teacher');
  assert.equal(check.assetId,'PC-002');
  assert.ok(statements.some(sql => sql.includes("set status='planned',completed_at=null,inspection_id=null")));
  assert.ok(statements.some(sql => sql.includes("set status='completed',completed_at=$2,inspection_id=$3")));
  assert.equal(auditDetails[0]?.action,'check.update');
  assert.equal(auditDetails[0]?.details.checkId,'CHK-123');
  role = 'specialist';
  assert.equal((await mutate('PATCH',{note:'No'})).status,403);
  assert.equal((await mutate('DELETE')).status,403);
  role = 'admin';
  assert.equal((await mutate('DELETE')).status,200);
  assert.equal(auditDetails[1]?.action,'check.delete');
  assert.equal((await mutate('DELETE')).status,404);
  const list = await fetch(base+'/api/checks',{headers:{Cookie:'__Host-campusasset-access=fixture'}});
  assert.deepEqual(await list.json(),{checks:[]});
});
