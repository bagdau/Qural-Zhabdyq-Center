import test from 'node:test';
import assert from 'node:assert/strict';
import { assetIdFromInput } from '../web/src/api.ts';

test('old QR URL and manual code open the same passport', () => {
  const origins = ['https://assets.example.edu'];
  assert.equal(assetIdFromInput('pc-405-012', origins), 'PC-405-012');
  assert.equal(assetIdFromInput('https://assets.example.edu/computer/PC-405-012', origins), 'PC-405-012');
  assert.equal(assetIdFromInput('https://evil.example/computer/PC-405-012', origins), null);
  assert.equal(assetIdFromInput('https://assets.example.edu.evil.example/computer/PC-405-012', origins), null);
  assert.equal(assetIdFromInput('https://assets.example.edu/computer/PC-405-012/other', origins), null);
});
