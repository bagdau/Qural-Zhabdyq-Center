import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import type pg from 'pg';
import { makeStore } from '../api-ts/store.ts';
import { makeHandler } from '../api-ts/http.ts';

const submissionId = '4b4c93e1-e053-49d8-bbf7-3e1c908fd9f0';
const user = { id:'a57f3bc8-e6ff-463a-a487-de546d767930', email:'admin@example.edu', name:'Admin', role:'admin' as const };

test('replaying a submitted inspection returns its saved result without another insert', async () => {
  const statements: string[] = [];
  const saved = { id:'existing-check', assetId:'PC-405-22', inspector:'Admin', result:'Сәйкес', note:'Saved', checkedAt:'2026-11-27T10:44:00Z', inspector_id:user.id, deleted_at:null };
  const query = async (sql: string) => {
    statements.push(sql);
    if (sql.includes('from campusasset.inspections where submission_id=$1')) return { rows:[saved], rowCount:1 };
    return { rows:[], rowCount:0 };
  };
  const pool = { connect:async () => ({ query, release:() => undefined }) } as unknown as pg.Pool;
  const result = await makeStore(pool).addCheck('PC-405-22',{result:'Сәйкес',note:'Changed',submissionId},user);
  assert.deepEqual(result,{id:saved.id,assetId:saved.assetId,inspector:saved.inspector,result:saved.result,note:saved.note,checkedAt:saved.checkedAt});
  assert.ok(statements.includes('commit'));
  assert.ok(!statements.some(sql => /insert into campusasset\.inspections|update campusasset\.inspection_plans/.test(sql)));
});

test('unexpected API errors log SQL diagnostics without request content or secrets', async t => {
  const secret = 'sensitive-check-note';
  const logs: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { logs.push(args.map(String).join(' ')); };
  t.after(() => { console.error = original; });
  const error = Object.assign(new Error(secret),{ code:'23514', constraint:'inspection_plan_completion', table:'inspection_plans' });
  const pool = { query:async () => { throw error; } } as unknown as pg.Pool;
  const server = http.createServer(makeHandler(pool)).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const response = await fetch(`http://127.0.0.1:${(server.address() as {port:number}).port}/api/health`);
  assert.equal(response.status,500);
  assert.deepEqual(await response.json(),{error:'Сервер қатесі.'});
  assert.match(logs.join('\n'),/"route":"\/api\/health"/);
  assert.match(logs.join('\n'),/"code":"23514"/);
  assert.match(logs.join('\n'),/"constraint":"inspection_plan_completion"/);
  assert.ok(!logs.join('\n').includes(secret));
});
