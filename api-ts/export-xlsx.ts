import ExcelJS from '@excel.js/exceljs';
import type { Asset } from './types.js';

export const exportColumns = [
  { key: 'id', header: 'Компьютер коды', width: 19 },
  { key: 'name', header: 'Атауы', width: 27 },
  { key: 'building', header: 'Корпус', width: 22 },
  { key: 'room', header: 'Кабинет', width: 15 },
  { key: 'inventoryNo', header: 'Түгендеу нөмірі', width: 22 },
  { key: 'cpu', header: 'Процессор', width: 25 },
  { key: 'systemSerial', header: 'Жүйелік блоктың сериялық нөмірі', width: 31 },
  { key: 'monitor', header: 'Монитор', width: 25 },
  { key: 'monitorSerial', header: 'Монитордың сериялық нөмірі', width: 31 },
  { key: 'keyboard', header: 'Пернетақта', width: 25 },
  { key: 'keyboardSerial', header: 'Пернетақтаның сериялық нөмірі', width: 31 },
  { key: 'mouse', header: 'Тінтуір', width: 25 },
  { key: 'mouseSerial', header: 'Тінтуірдің сериялық нөмірі', width: 31 },
  { key: 'status', header: 'Жағдайы', width: 22 },
  { key: 'notes', header: 'Ескерту', width: 42 }
] as const;

export function safeExcelText(value: unknown): string {
  const text = String(value ?? '');
  return /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
}

export async function makeXlsx(assets: Asset[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Qural-Zhabdyq Center';
  const sheet = workbook.addWorksheet('Жабдықтар', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = exportColumns.map(column => ({ ...column }));
  sheet.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + exportColumns.length)}${Math.max(2, assets.length + 1)}` };
  const header = sheet.getRow(1);
  header.height = 34;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF214A74' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  for (const [index, asset] of assets.entries()) {
    const row = sheet.addRow(Object.fromEntries(exportColumns.map(column => [column.key, safeExcelText(asset[column.key])])));
    row.height = 24;
    row.eachCell(cell => {
      cell.numFmt = '@';
      cell.alignment = { vertical: 'middle', wrapText: true };
      if (index % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F6FA' } };
    });
  }
  const bytes = await workbook.xlsx.writeBuffer();
  return Buffer.from(bytes);
}
