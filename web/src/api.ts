export type Role = 'teacher' | 'employee' | 'specialist' | 'admin';
export type User = { id: string; email: string; name: string; role: Role };
export type Asset = { id: string; name: string; room: string; building: string; inventoryNo: string; status: string; notes: string; cpu: string; systemSerial: string; monitor: string; monitorSerial: string; keyboard: string; keyboardSerial: string; mouse: string; mouseSerial: string; roomId: string | null; floor: number | null; createdAt: string; updatedAt: string };
export type Building = { id: string; name: string; address: string; floors: number; rooms: number; assets: number };
export type Floor = { id: string; buildingId: string; level: number; title: string; rooms: number };
export type Room = { id: string; buildingId: string; floorId: string | null; number: string; title: string; assets: number };
export type Locations = { buildings: Building[]; floors: Floor[]; rooms: Room[] };
export type Check = { id: string; assetId: string; inspector: string; result: string; note: string; checkedAt: string };
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (options.method && options.method !== 'GET') headers.set('X-CampusAsset-Request', '1');
  const response = await fetch('/api/' + path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    if ((response.status === 401 || response.status === 403) && !path.startsWith('auth/')) window.dispatchEvent(new Event('campusasset:access-lost'));
    throw new ApiError(typeof data === 'object' && data !== null && 'error' in data ? String(data.error) : 'Сұрау орындалмады.', response.status);
  }
  return data as T;
}
export async function downloadExcel() {
  const response = await fetch('/api/export.xlsx', { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new ApiError(data.error || 'Экспорт жүктелмеді.', response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a'); link.href = url; link.download = 'qural-zhabdyq-center.xlsx'; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function assetIdFromInput(raw: string, origins: string[]): string | null {
  const value = raw.trim();
  const valid = /^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/;
  if (valid.test(value)) return value.toUpperCase();
  try {
    const url = new URL(value);
    if (!origins.includes(url.origin) || url.username || url.password || url.hash) return null;
    const match = /^\/computer\/([A-Za-z0-9-]{3,40})\/?$/.exec(url.pathname);
    if (match && valid.test(match[1])) return match[1].toUpperCase();
  } catch { /* Manual codes are checked above. */ }
  return null;
}
