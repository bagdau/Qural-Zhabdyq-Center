import { createHmac } from 'node:crypto';
import { HttpError } from './types.js';

export type AccountRole = 'admin' | 'employee' | 'specialist';
export type Account = { id: string; email: string; name: string; role: AccountRole | null; createdAt: string; lastSignInAt: string | null };
type AuthUser = { id?: string; email?: string; app_metadata?: Record<string, unknown>; created_at?: string; last_sign_in_at?: string | null };

const roles = new Set<AccountRole>(['admin', 'employee', 'specialist']);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const basePath = () => (process.env.SUPABASE_AUTH_BASE_PATH || '/auth/v1/').replace(/\/?$/, '/');

function serviceToken(): string {
  const configured = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (configured) return configured;
  const secret = process.env.LOCAL_AUTH_JWT_SECRET;
  if (process.env.ALLOW_LOCAL_AUTH_HTTP !== '1' || !secret || secret.length < 32) throw new HttpError(503, 'Пайдаланушыларды басқару бапталмаған.');
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const content = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ aud: 'authenticated', role: 'service_role', iss: 'supabase', iat: now, exp: now + 300 })}`;
  return `${content}.${createHmac('sha256', secret).update(content).digest('base64url')}`;
}

async function adminCall(path: string, init: { method?: string; body?: object } = {}): Promise<unknown> {
  const base = process.env.SUPABASE_URL;
  if (!base) throw new HttpError(503, 'Кіру қызметі бапталмаған.');
  const url = new URL(base);
  if (url.protocol !== 'https:' && !(process.env.ALLOW_LOCAL_AUTH_HTTP === '1' && ['auth', 'localhost', '127.0.0.1'].includes(url.hostname))) throw new HttpError(503, 'Кіру қызметінің мекенжайы қауіпсіз емес.');
  const token = serviceToken();
  let response: Response;
  try {
    response = await fetch(new URL(basePath() + path, url), {
      method: init.method || 'GET', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { apikey: token, Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined
    });
  } catch { throw new HttpError(503, 'Кіру қызметі уақытша қолжетімсіз.'); }
  if (response.status === 429) throw new HttpError(429, 'Сұрау тым көп. Біраз уақыттан кейін қайталап көріңіз.');
  if (response.status >= 500) throw new HttpError(503, 'Кіру қызметі уақытша қолжетімсіз.');
  if (response.status === 401 || response.status === 403) throw new HttpError(503, 'Пайдаланушыларды басқару бапталмаған.');
  if (!response.ok) {
    if (response.status === 404) throw new HttpError(404, 'Пайдаланушы табылмады.');
    if (response.status === 422) throw new HttpError(409, 'Электрондық пошта тіркелген немесе деректер дұрыс емес.');
    throw new HttpError(400, 'Пайдаланушы деректерін сақтау мүмкін болмады.');
  }
  return response.json().catch(() => ({}));
}

function asAccount(raw: AuthUser): Account {
  const role = raw.app_metadata?.campusasset_role;
  const name = raw.app_metadata?.campusasset_name;
  return {
    id: String(raw.id || ''), email: String(raw.email || ''),
    name: typeof name === 'string' && name.trim() ? name.trim() : String(raw.email || ''),
    role: role === 'teacher' ? 'specialist' : typeof role === 'string' && roles.has(role as AccountRole) ? role as AccountRole : null,
    createdAt: String(raw.created_at || ''), lastSignInAt: raw.last_sign_in_at || null
  };
}

export async function listAccounts(): Promise<Account[]> {
  const accounts: Account[] = [];
  for (let page = 1; page <= 10; page++) {
    const result = await adminCall(`admin/users?page=${page}&per_page=100`) as { users?: AuthUser[] };
    const users = result.users || [];
    accounts.push(...users.map(asAccount));
    if (users.length < 100) break;
  }
  return accounts;
}

export async function createAccount(body: Record<string, unknown>): Promise<Account> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = body.role;
  const password = body.password;
  if (!emailPattern.test(email) || email.length > 254 || !name || name.length > 100 || typeof role !== 'string' || !roles.has(role as AccountRole) || typeof password !== 'string' || password.length < 8 || password.length > 128) throw new HttpError(400, 'Пайдаланушы деректерін тексеріңіз.');
  const result = await adminCall('admin/users', { method: 'POST', body: { email, password, email_confirm: true, app_metadata: { campusasset_role: role, campusasset_name: name } } }) as AuthUser;
  return asAccount(result);
}

export async function inviteAccount(body: Record<string, unknown>): Promise<Account> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = body.role;
  if (!emailPattern.test(email) || email.length > 254 || !name || name.length > 100 || typeof role !== 'string' || !roles.has(role as AccountRole)) throw new HttpError(400, 'Пайдаланушы деректерін тексеріңіз.');
  const invited = await adminCall('invite', { method: 'POST', body: { email } }) as AuthUser;
  if (!invited.id) throw new HttpError(503, 'Шақыруды сақтау мүмкін болмады.');
  const result = await adminCall(`admin/users/${invited.id}`, { method: 'PUT', body: { app_metadata: { ...invited.app_metadata, campusasset_role: role, campusasset_name: name } } }) as AuthUser;
  return asAccount(result);
}

export async function deleteAccount(id: string, actorId: string): Promise<Account> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Пайдаланушы ID-і дұрыс емес.');
  if (id.toLowerCase() === actorId.toLowerCase()) throw new HttpError(409, 'Өз тіркелгіңізді өшіруге болмайды.');
  const target = asAccount(await adminCall(`admin/users/${id}`) as AuthUser);
  if (target.role === 'admin') {
    const others = (await listAccounts()).filter(account => account.role === 'admin' && account.id !== target.id);
    if (!others.length) throw new HttpError(409, 'Соңғы әкімшіні өшіруге болмайды.');
  }
  await adminCall(`admin/users/${id}`, { method: 'DELETE' });
  return target;
}

export async function updateAccount(id: string, body: Record<string, unknown>): Promise<Account> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Пайдаланушы ID-і дұрыс емес.');
  const current = await adminCall(`admin/users/${id}`) as AuthUser;
  const patch: Record<string, unknown> = {};
  if ('email' in body) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!emailPattern.test(email) || email.length > 254) throw new HttpError(400, 'Электрондық пошта дұрыс емес.');
    patch.email = email;
  }
  if ('password' in body) {
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) throw new HttpError(400, 'Құпиясөз кемінде 8 таңбадан тұруы керек.');
    patch.password = body.password;
  }
  if ('role' in body || 'name' in body) {
    const metadata = { ...current.app_metadata };
    if ('role' in body) {
      if (body.role !== null && (typeof body.role !== 'string' || !roles.has(body.role as AccountRole))) throw new HttpError(400, 'Рөл дұрыс емес.');
      if (body.role === null) metadata.campusasset_role = 'revoked';
      else metadata.campusasset_role = body.role;
    }
    if ('name' in body) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 100) throw new HttpError(400, 'Аты дұрыс емес.');
      metadata.campusasset_name = name;
    }
    patch.app_metadata = metadata;
  }
  if (!Object.keys(patch).length) throw new HttpError(400, 'Өзгеріс берілмеген.');
  const result = await adminCall(`admin/users/${id}`, { method: 'PUT', body: patch }) as AuthUser;
  return asAccount(result);
}
