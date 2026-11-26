export type Role = 'admin' | 'teacher' | 'employee' | 'specialist';
export type User = { id: string; email: string; role: Role; name: string };
export type Asset = { id: string; name: string; room: string; building: string; inventoryNo: string; status: string; notes: string; cpu: string; systemSerial: string; monitor: string; monitorSerial: string; keyboard: string; keyboardSerial: string; mouse: string; mouseSerial: string; createdAt: string; updatedAt: string };
export type Check = { id: string; assetId: string; inspector: string; result: string; note: string; checkedAt: string };
export type InspectionPlan = { id: string; assetId: string; title: string; dueDate: string; status: 'planned' | 'completed'; createdAt: string; completedAt: string | null; checkId: string | null };
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export function record(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Жіберілген деректердің пішімі дұрыс емес.'); return value as Record<string, unknown>; }
