import { Asset, HttpError } from './types.js';
export const ID_REGEX = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
const statuses = new Set(['Жұмыс істейді', 'Жөндеу қажет', 'Қолданыста емес']);
const results = new Set(['Сәйкес', 'Ақау анықталды', 'Құрылғы жетіспейді']);
const limits = { id: 40, name: 100, room: 30, building: 80, cpu: 120, systemSerial: 100, monitor: 120, monitorSerial: 100, keyboard: 120, keyboardSerial: 100, mouse: 120, mouseSerial: 100, inventoryNo: 100, status: 40, notes: 500 } as const;
function text(value: unknown, max: number): string { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
export function validateAsset(body: Record<string, unknown>, existingId?: string): Asset {
  const asset = Object.fromEntries(Object.entries(limits).map(([key, limit]) => [key, text(body[key], limit)])) as unknown as Asset;
  asset.id = asset.id.toUpperCase();
  if (!ID_REGEX.test(asset.id)) throw new HttpError(400, 'ID тек A–Z, 0–9 және сызықшадан тұруы керек (3–40 таңба).');
  if (existingId && existingId !== asset.id) throw new HttpError(400, 'Компьютер ID-ін өзгертуге болмайды.');
  if (!asset.name || !asset.room) throw new HttpError(400, 'Компьютер атауы мен кабинет нөмірін толтырыңыз.');
  if (!statuses.has(asset.status)) asset.status = 'Жұмыс істейді';
  return asset;
}
export function validateCheck(body: Record<string, unknown>): { result: string; note: string; submissionId: string } {
  const result = text(body.result, 40);
  if (!results.has(result)) throw new HttpError(400, 'Тексеру нәтижесі қате.');
  const submissionId = text(body.submissionId, 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) throw new HttpError(400, 'Жіберу идентификаторы дұрыс емес.');
  return { result, note: text(body.note, 500), submissionId };
}
export function validatePlan(body: Record<string, unknown>, create: boolean): { assetId?: string; title?: string; dueDate?: string } {
  const result: { assetId?: string; title?: string; dueDate?: string } = {};
  if (create || Object.hasOwn(body, 'assetId')) {
    if (typeof body.assetId !== 'string' || !ID_REGEX.test(body.assetId)) throw new HttpError(400, 'Жабдық коды дұрыс емес.');
    result.assetId = body.assetId;
  }
  if (create || Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 120) throw new HttpError(400, 'Тапсырма атауын енгізіңіз (3–120 таңба).');
    result.title = body.title.trim();
  }
  if (create || Object.hasOwn(body, 'dueDate')) {
    if (typeof body.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) || !Number.isFinite(Date.parse(body.dueDate)) || new Date(body.dueDate).toISOString().slice(0, 10) !== body.dueDate) throw new HttpError(400, 'Тексеру күнін дұрыс енгізіңіз.');
    result.dueDate = body.dueDate;
  }
  if (!create && !Object.hasOwn(body, 'title') && !Object.hasOwn(body, 'dueDate')) throw new HttpError(400, 'Өзгеретін өрісті енгізіңіз.');
  if (!create && Object.hasOwn(body, 'assetId')) throw new HttpError(400, 'Тапсырма жабдығын өзгертуге болмайды.');
  return result;
}
