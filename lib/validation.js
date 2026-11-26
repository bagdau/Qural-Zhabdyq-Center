'use strict';

const ID_REGEX = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
const statuses = new Set(['Жұмыс істейді', 'Жөндеу қажет', 'Қолданыста емес']);
const checkResults = new Set(['Сәйкес', 'Ақау анықталды', 'Құрылғы жетіспейді']);
const fieldLimit = { id: 40, name: 100, room: 30, building: 80, cpu: 120, systemSerial: 100,
  monitor: 120, monitorSerial: 100, keyboard: 120, keyboardSerial: 100,
  mouse: 120, mouseSerial: 100, inventoryNo: 100, status: 40, notes: 500 };
function cleanText(v, max) { return String(v ?? '').trim().slice(0, max); }
function validateAsset(body, existingId) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Қате деректер.');
  const a = {};
  for (const [key, limit] of Object.entries(fieldLimit)) a[key] = cleanText(body[key], limit);
  a.id = a.id.toUpperCase();
  if (!ID_REGEX.test(a.id)) throw new Error('ID тек A–Z, 0–9 және сызықшадан тұруы керек (3–40 таңба).');
  if (existingId && existingId !== a.id) throw new Error('Компьютер ID-ін өзгертуге болмайды.');
  if (!a.name || !a.room) throw new Error('Компьютер атауы мен кабинет нөмірін толтырыңыз.');
  if (!statuses.has(a.status)) a.status = 'Жұмыс істейді';
  return a;
}
function validateCheck(body) {
  if (!body || typeof body !== 'object') throw new Error('Тексеру деректері қате.');
  const inspector = cleanText(body.inspector, 100);
  const result = cleanText(body.result, 40);
  const note = cleanText(body.note, 500);
  if (!inspector) throw new Error('Тексерушінің аты қажет.');
  if (!checkResults.has(result)) throw new Error('Тексеру нәтижесі қате.');
  return { inspector, result, note };
}

module.exports = { validateAsset, validateCheck, ID_REGEX };
