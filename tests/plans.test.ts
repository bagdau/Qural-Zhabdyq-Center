import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlan } from '../api-ts/validation';

test('planned inspections require an existing code, title and real calendar date', () => {
  assert.deepEqual(validatePlan({assetId:'PC-405-01',title:'  Жоспарлы тексеру  ',dueDate:'2026-11-30'},true),{
    assetId:'PC-405-01',title:'Жоспарлы тексеру',dueDate:'2026-11-30'
  });
  for (const body of [
    {assetId:'PC-405-01',title:'Тексеру',dueDate:'2026-02-30'},
    {assetId:'../PC',title:'Тексеру',dueDate:'2026-11-30'},
    {assetId:'PC-405-01',title:'X',dueDate:'2026-11-30'}
  ]) assert.throws(() => validatePlan(body,true));
  assert.deepEqual(validatePlan({dueDate:'2026-12-01'},false),{dueDate:'2026-12-01'});
  assert.throws(() => validatePlan({assetId:'PC-405-02'},false));
});
