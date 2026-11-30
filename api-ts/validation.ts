import { Asset, HttpError } from './types.js';
export const ID_REGEX = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
const statuses = new Set(['Жұмыс істейді', 'Жөндеу қажет', 'Қолданыста емес']);
const results = new Set(['Сәйкес', 'Ақау анықталды', 'Құрылғы жетіспейді']);
const limits = { id: 40, name: 100, room: 30, building: 80, cpu: 120, systemSerial: 100, monitor: 120, monitorSerial: 100, keyboard: 120, keyboardSerial: 100, mouse: 120, mouseSerial: 100, inventoryNo: 100, status: 40, notes: 500 } as const;
function text(value: unknown, max: number): string { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validateAsset(body: Record<string, unknown>, existingId?: string): Asset {
  const asset = Object.fromEntries(Object.entries(limits).map(([key, limit]) => [key, text(body[key], limit)])) as unknown as Asset;
  const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
  if (roomId && !UUID_REGEX.test(roomId)) throw new HttpError(400, 'Кабинет идентификаторы дұрыс емес.');
  asset.roomId = roomId ? roomId.toLowerCase() : null;
  asset.floor = null;
  asset.id = asset.id.toUpperCase();
  if (!ID_REGEX.test(asset.id)) throw new HttpError(400, 'ID тек A–Z, 0–9 және сызықшадан тұруы керек (3–40 таңба).');
  if (existingId && existingId !== asset.id) throw new HttpError(400, 'Компьютер ID-ін өзгертуге болмайды.');
  if (!asset.name || (!asset.room && !asset.roomId)) throw new HttpError(400, 'Компьютер атауы мен кабинет нөмірін толтырыңыз.');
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
export function validateCheckEdit(body: Record<string, unknown>): { result?: string; note?: string; checkedAt?: string; assetId?: string } {
  const allowed = new Set(['result', 'note', 'checkedAt', 'assetId']);
  const keys = Object.keys(body);
  if (!keys.length || keys.some(key => !allowed.has(key))) throw new HttpError(400, 'Өзгеретін тексеру өрістерін дұрыс енгізіңіз.');
  const change: { result?: string; note?: string; checkedAt?: string; assetId?: string } = {};
  if (Object.hasOwn(body, 'result')) {
    if (typeof body.result !== 'string' || !results.has(body.result)) throw new HttpError(400, 'Тексеру нәтижесі қате.');
    change.result = body.result;
  }
  if (Object.hasOwn(body, 'note')) {
    if (typeof body.note !== 'string' || body.note.length > 500) throw new HttpError(400, 'Ескерту 500 таңбадан аспауы керек.');
    change.note = body.note.trim();
  }
  if (Object.hasOwn(body, 'checkedAt')) {
    if (typeof body.checkedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(body.checkedAt)) throw new HttpError(400, 'Тексеру күні дұрыс емес.');
    const date = new Date(body.checkedAt);
    if (!Number.isFinite(date.getTime())) throw new HttpError(400, 'Тексеру күні дұрыс емес.');
    change.checkedAt = date.toISOString();
  }
  if (Object.hasOwn(body, 'assetId')) {
    if (typeof body.assetId !== 'string' || !ID_REGEX.test(body.assetId)) throw new HttpError(400, 'Жабдық коды дұрыс емес.');
    change.assetId = body.assetId;
  }
  return change;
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

export type LocationInput = { buildingId?: string; floorId?: string | null; name?: string; address?: string; level?: number; title?: string; number?: string };
function required(value: unknown, min: number, max: number, message: string): string {
  const result = typeof value === 'string' ? value.trim() : '';
  if (result.length < min || result.length > max) throw new HttpError(400, message);
  return result;
}
export function validateLocation(kind: 'buildings' | 'floors' | 'rooms', body: Record<string, unknown>, create: boolean): LocationInput {
  const out: LocationInput = {};
  if (kind === 'buildings') {
    if (create || Object.hasOwn(body, 'name')) out.name = required(body.name, 1, 80, 'Корпус атауын енгізіңіз (1–80 таңба).');
    if (Object.hasOwn(body, 'address')) { if (typeof body.address !== 'string' || body.address.trim().length > 200) throw new HttpError(400, 'Мекенжай 200 таңбадан аспауы керек.'); out.address = body.address.trim(); }
    else if (create) out.address = '';
  } else {
    if (create) { if (typeof body.buildingId !== 'string' || !UUID_REGEX.test(body.buildingId)) throw new HttpError(400, 'Корпус идентификаторы дұрыс емес.'); out.buildingId = body.buildingId.toLowerCase(); }
    else if (Object.hasOwn(body, 'buildingId')) throw new HttpError(400, 'Объектінің корпусын өзгертуге болмайды.');
    if (kind === 'floors') {
      if (create || Object.hasOwn(body, 'level')) {
        const level = typeof body.level === 'string' && body.level.trim() !== '' ? Number(body.level) : body.level;
        if (typeof level !== 'number' || !Number.isInteger(level) || level < -5 || level > 100) throw new HttpError(400, 'Қабат нөмірі −5 пен 100 аралығындағы бүтін сан болуы керек.');
        out.level = level;
      }
      if (Object.hasOwn(body, 'title')) { if (typeof body.title !== 'string' || body.title.trim().length > 60) throw new HttpError(400, 'Қабат атауы 60 таңбадан аспауы керек.'); out.title = body.title.trim(); }
      else if (create) out.title = '';
    } else {
      if (create || Object.hasOwn(body, 'number')) out.number = required(body.number, 1, 30, 'Кабинет нөмірін енгізіңіз (1–30 таңба).');
      if (Object.hasOwn(body, 'title')) { if (typeof body.title !== 'string' || body.title.trim().length > 80) throw new HttpError(400, 'Кабинет атауы 80 таңбадан аспауы керек.'); out.title = body.title.trim(); }
      else if (create) out.title = '';
      if (Object.hasOwn(body, 'floorId') || create) {
        const floor = body.floorId;
        if (floor === null || floor === undefined || floor === '') out.floorId = null;
        else if (typeof floor === 'string' && UUID_REGEX.test(floor)) out.floorId = floor.toLowerCase();
        else throw new HttpError(400, 'Қабат идентификаторы дұрыс емес.');
      }
    }
  }
  if (!create && !Object.keys(out).length) throw new HttpError(400, 'Өзгеретін өрісті енгізіңіз.');
  return out;
}
