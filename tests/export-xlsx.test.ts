import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from '@excel.js/exceljs';
import { exportColumns, makeXlsx, safeExcelText } from '../api-ts/export-xlsx';
import type { Asset } from '../api-ts/types';

test('XLSX export has separate labeled columns and keeps untrusted values as text', async () => {
  const asset: Asset = {
    id: 'PC-101-001', name: 'Компьютер', building: '1 корпус', room: '101', inventoryNo: 'INV-001',
    cpu: 'Core i5', systemSerial: '=SUM(A1:A2)', monitor: 'Монитор', monitorSerial: '+123456',
    keyboard: 'Пернетақта', keyboardSerial: '@example', mouse: 'Тінтуір', mouseSerial: '-42',
    status: 'Жұмыс істейді', notes: 'Қалыпты', createdAt: '', updatedAt: ''
  };
  const bytes = await makeXlsx([asset]);
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const sheet = workbook.getWorksheet('Жабдықтар');
  assert.ok(sheet);
  assert.equal(sheet.columnCount, exportColumns.length);
  assert.deepEqual(sheet.getRow(1).values.slice(1), exportColumns.map(column => column.header));
  assert.equal(sheet.getCell('A2').value, asset.id);
  assert.equal(sheet.getCell('D2').value, asset.room);
  assert.equal(sheet.getCell('G2').value, "'=SUM(A1:A2)");
  assert.equal(sheet.getCell('I2').value, "'+123456");
  assert.equal(sheet.getCell('K2').value, "'@example");
  assert.equal(sheet.getCell('M2').value, "'-42");
  assert.equal(sheet.getCell('G2').type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('G2').numFmt, '@');
  assert.equal(sheet.rowCount, 2);
});

test('XLSX remains valid with no assets and neutralizes leading whitespace formulas', async () => {
  assert.equal(safeExcelText('  =1+1'), "'  =1+1");
  assert.equal(safeExcelText('\t=1+1'), "'\t=1+1");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await makeXlsx([]));
  const sheet = workbook.getWorksheet('Жабдықтар');
  assert.ok(sheet);
  assert.equal(sheet.getCell('A1').value, 'Компьютер коды');
  assert.equal(sheet.rowCount, 1);
});
